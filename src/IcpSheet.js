/**
 * IcpSheet.gs · CODE_VERSION 79 · Partner ICP from the "ICP" tab of the
 * Storm King Partner Contracts sheet, until the Dash reads Spot directly
 * (Stan, 11/11: "download all the ICP information for each partner from
 * StormSpot, add that to the partner tracking spreadsheet, and then just use
 * that as a reference for Event Dash until the two are fully connected").
 *
 * StormSpot stays the source of truth. The tab is a copy pulled from Spot
 * (its "Pulled from StormSpot" column says when); the Dash only reads it.
 *
 * WHAT IT POWERS while Spot isn't connected (no STORMSPOT_POOL_URL):
 *   - the invite builder's sponsor ICP cards, and
 *   - an invite pool built from the Dash's own past guests (everyone on any
 *     event's RSVP sheet), filtered by each sponsor's level and title rules.
 *   Revenue, verticals, geography and platform can't be checked for past
 *   guests (the RSVP sheets don't hold them), so those rules are shown but
 *   don't filter. Once Spot is connected, the builder uses Spot's own scorer.
 *
 * Sheet id: Script Property PARTNER_ICP_SHEET_ID, else the default below.
 */

var ICP_SHEET_DEFAULT_ = '1dTruUo8P5vUsnC-WKxjCerWNps_jgJiK-7ACWKH3dQI';
var ICP_TAB_ = 'ICP';
var ICP_LEVEL_RANK_ = { 'Manager': 1, 'Senior': 1, 'Director': 2, 'Head': 2.5, 'VP': 3, 'C-Suite': 4 };

function icpSheetId_() {
  return String(PropertiesService.getScriptProperties().getProperty('PARTNER_ICP_SHEET_ID') || ICP_SHEET_DEFAULT_).trim();
}

function icpSplit_(v, sep) {
  return String(v || '').split(sep || /\s*\/\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
}

function icpMoney_(v) {
  var m = String(v || '').replace(/[$,\s]/g, '').match(/^([\d.]+)([kmb])?$/i);
  if (!m) return null;
  return Number(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[String(m[2] || '').toLowerCase()] || 1);
}

function icpDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  if (typeof v === 'number' && v > 30000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().substring(0, 10);  // sheet serial
  return String(v || '').substring(0, 10);
}

/** Every row of the ICP tab as { partner, status, summary, pulledAt, notes }. Cached 1 hour. */
function sheetIcpAll_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('icpSheet_v1');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var sh = SpreadsheetApp.openById(icpSheetId_()).getSheetByName(ICP_TAB_);
  if (!sh || sh.getLastRow() < 2) return [];
  var data = sh.getDataRange().getValues(), h = data[0].map(function (x) { return String(x || '').trim().toLowerCase(); });
  var col = function (start) { for (var i = 0; i < h.length; i++) if (h[i].indexOf(start) === 0) return i; return -1; };
  var C = { partner: col('partner'), status: col('stormspot status'), source: col('icp source'), level: col('seniority'), titles: col('title'),
            ind: col('industries'), vert: col('verticals to target'), avoid: col('verticals to avoid'), rev: col('min revenue'), geo: col('geography'),
            plat: col('platforms'), other: col('other rules'), edited: col('stormspot last'), pulled: col('pulled'), notes: col('notes') };
  var g = function (r, k) { return C[k] >= 0 ? r[C[k]] : ''; };
  var out = data.slice(1).filter(function (r) { return String(g(r, 'partner')).trim(); }).map(function (r) {
    var titles = String(g(r, 'titles') || '').trim(), other = String(g(r, 'other') || '');
    var hasIcp = !/no icp row/i.test(String(g(r, 'source'))) && !!(String(g(r, 'level')) + titles + String(g(r, 'ind')) + String(g(r, 'vert')) + String(g(r, 'rev'))).trim();
    return {
      partner: String(g(r, 'partner')).trim(), status: String(g(r, 'status') || ''), pulledAt: icpDate_(g(r, 'pulled')), notes: String(g(r, 'notes') || ''),
      summary: !hasIcp ? null : {
        lane: 'sheet', levels: icpSplit_(g(r, 'level'), /\s*[,/]\s*/),
        titles: /^boolean:/i.test(titles) ? [titles.replace(/^boolean:\s*/i, '')] : icpSplit_(titles),
        titleBoolean: /^boolean:/i.test(titles),
        industries: icpSplit_(g(r, 'ind')), verticals: icpSplit_(g(r, 'vert')), avoid: icpSplit_(g(r, 'avoid'), /\s*,\s*/),
        revenueMin: icpMoney_(g(r, 'rev')), platforms: icpSplit_(g(r, 'plat')), requiredTech: [], productMin: null, skuMin: null,
        geographies: icpSplit_(g(r, 'geo')), industriesMustMatch: /industry must match/i.test(other), other: other, editedAt: icpDate_(g(r, 'edited'))
      }
    };
  });
  try { cache.put('icpSheet_v1', JSON.stringify(out), 3600); } catch (e) {}
  return out;
}

/** The ICP tab row for one partner (name match ignores case and punctuation), or null. */
function sheetIcpFor_(partner) {
  var p = String(partner || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!p) return null;
  var rows = [];
  try { rows = sheetIcpAll_(); } catch (e) { Logger.log('sheetIcpFor_: ' + e.message); return null; }
  return rows.filter(function (r) { return r.partner.toLowerCase().replace(/[^a-z0-9]/g, '') === p; })[0] || null;
}

// ───────────────────────── Checking a title against an ICP ─────────────────────────

/** The level a job title reads as, or '' when it doesn't say. */
function levelFromTitle_(t) {
  t = String(t || '').toLowerCase();
  if (!t) return '';
  if (/\b(chief|ceo|cmo|coo|cfo|cto|cro|cdo|cgo|cco|president|founder|co-?founder|owner|general manager)\b/.test(t) && !/\bvice president\b/.test(t)) return 'C-Suite';
  if (/\b(vp|vice president|svp|evp|avp)\b/.test(t)) return 'VP';
  if (/\bhead\b/.test(t)) return 'Head';
  if (/\bdirector\b/.test(t)) return 'Director';
  if (/\b(senior|sr\.?|lead|principal)\b/.test(t)) return 'Senior';
  if (/\b(manager|mgr)\b/.test(t)) return 'Manager';
  return '';
}

function icpTermIn_(term, title) {
  term = String(term || '').toLowerCase().trim();
  if (!term) return false;
  var esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp('(^|[^a-z0-9])' + esc + '($|[^a-z0-9])').test(title);
}

/** "(Marketing OR Brand) AND NOT (Lifecycle OR SMS)" against a lowercase title. */
function icpBoolean_(expr, title) {
  var toks = String(expr || '').match(/\(|\)|"[^"]*"|[^\s()]+/g) || [], i = 0;
  var peek = function () { return toks[i]; }, upper = function (x) { return String(x || '').toUpperCase(); };
  function primary() {
    var t = toks[i++];
    if (t === '(') { var v = orExpr(); if (peek() === ')') i++; return v; }
    if (upper(t) === 'NOT') return !primary();
    var words = [String(t || '').replace(/"/g, '')];  // a term can be several words: "email marketing"
    while (i < toks.length && toks[i] !== '(' && toks[i] !== ')' && ['AND', 'OR', 'NOT'].indexOf(upper(toks[i])) === -1) words.push(toks[i++].replace(/"/g, ''));
    return icpTermIn_(words.join(' '), title);
  }
  function andExpr() { var v = primary(); while (i < toks.length && (upper(peek()) === 'AND' || upper(peek()) === 'NOT')) { if (upper(peek()) === 'AND') i++; var w = primary(); v = v && w; } return v; }
  function orExpr() { var v = andExpr(); while (upper(peek()) === 'OR') { i++; var w = andExpr(); v = v || w; } return v; }
  try { return !!orExpr(); } catch (e) { return false; }
}

/**
 * One person against one sponsor's sheet ICP: { p, ok, r, v, s, u } (the same shape
 * Spot returns, plus u = what Apollo didn't know). Level and titles come from the RSVP
 * sheet; revenue, geography, platform and verticals from Apollo's company data (CV83).
 */
function sheetIcpCheck_(partner, S, title, co) {
  var t = String(title || '').toLowerCase();
  if (!t) return { p: partner, ok: false, r: 'no title on file', v: 0, s: false };
  var s = false;
  var min = 0;
  (S.levels || []).forEach(function (l) { var k = String(l).replace(/\+$/, '').trim(); var r = ICP_LEVEL_RANK_[k === 'C-Suite' || /^c-?suite/i.test(k) ? 'C-Suite' : k]; if (r && (!min || r < min)) min = r; });
  if (min) {
    var have = ICP_LEVEL_RANK_[levelFromTitle_(t)] || 0;
    if (!have) return { p: partner, ok: false, r: 'level not clear from title', v: 0, s: false };
    if (have < min - 1) return { p: partner, ok: false, r: 'below target level', v: 0, s: false };
    if (have < min) s = true;  // the one-level stretch picks allow
  }
  var titles = S.titles || [];
  if (titles.length) {
    var hit = S.titleBoolean ? icpBoolean_(titles[0], t)
      : titles.some(function (k) { return icpSplit_(k, /\s*\/\s*/).some(function (w) { return icpTermIn_(w, t); }); });
    if (!hit) return { p: partner, ok: false, r: 'title not a match', v: 0, s: false };
  }
  // CV83: revenue, geography, platform and verticals against Apollo's company data.
  var cc = coIcpCheck_(S, co || null);
  if (!cc.ok) return { p: partner, ok: false, r: cc.r, v: 0, s: false };
  return { p: partner, ok: true, r: '', v: 0, s: s, u: cc.unknown };
}

// ───────────────────────── The pool without Spot: past guests ─────────────────────────

function icpCachePut_(key, text, secs) {
  var cache = CacheService.getScriptCache(), size = 95000, n = Math.ceil(text.length / size), pieces = {};
  if (n > 40) return;
  for (var j = 0; j < n; j++) pieces[key + '_' + j] = text.substring(j * size, (j + 1) * size);
  cache.putAll(pieces, secs); cache.put(key, String(n), secs);
}

function icpCacheGet_(key) {
  var cache = CacheService.getScriptCache(), head = cache.get(key);
  if (!head) return null;
  var n = Number(head), keys = [];
  for (var i = 0; i < n; i++) keys.push(key + '_' + i);
  var parts = cache.getAll(keys), joined = '';
  for (var k = 0; k < n; k++) { if (parts[keys[k]] == null) return null; joined += parts[keys[k]]; }
  try { return JSON.parse(joined); } catch (e) { return null; }
}

/** Everyone on any event's RSVP sheet: { email: { n, t, co, rn, rl, m: [metros] } }. Cached 6 hours. */
function pastGuestPool_() {
  var hit = icpCacheGet_('pastGuests_v1');
  if (hit) return hit;
  var people = {};
  getEventsFromConfig_lite_().forEach(function (ev) {
    if (!ev.responseSheetUrl) return;
    var data;
    try { data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues(); }
    catch (e) { Logger.log('pastGuestPool_ ' + ev.eventName + ': ' + e.message); return; }
    if (data.length < 2) return;
    var c = checkinCols_(data[0]);
    if (c.email < 0) return;
    var d = String(ev.eventDate || '').substring(0, 10), metro = inviteMetroFor_(ev);
    for (var i = 1; i < data.length; i++) {
      var r = data[i], em = String(r[c.email] || '').trim().toLowerCase();
      if (em.indexOf('@') < 1) continue;
      var p = people[em] || (people[em] = { n: '', t: '', co: '', rn: 0, rl: '', m: [] });
      var name = c.first >= 0 ? (String(r[c.first] || '') + ' ' + String(c.last >= 0 ? r[c.last] || '' : '')).trim() : String(c.name >= 0 ? r[c.name] || '' : '').trim();
      var newer = !p.rl || d >= p.rl;  // the latest RSVP's name, title and company win
      if (name && (newer || !p.n)) p.n = name;
      if (c.title >= 0 && r[c.title] && (newer || !p.t)) p.t = String(r[c.title]).trim();
      if (c.org >= 0 && r[c.org] && (newer || !p.co)) p.co = String(r[c.org]).trim();
      p.rn++;
      if (newer) p.rl = d;
      if (metro && p.m.indexOf(metro) === -1) p.m.push(metro);
    }
  });
  try { icpCachePut_('pastGuests_v1', JSON.stringify(people), 21600); } catch (e) { Logger.log('pastGuestPool_ cache: ' + e.message); }
  return people;
}

/**
 * The same shape fetchSpotPool_ returns, built from past guests and the ICP tab,
 * so buildInviteList scores it the same way. Spot-only lanes (topics, signals,
 * asks, target accounts, membership) simply don't light up.
 */
function sheetInvitePool_(sponsors, metros) {
  var icps = (sponsors || []).map(function (s) { var row = sheetIcpFor_(s); return { name: s, row: row }; });
  var partners = {};
  try { sheetIcpAll_().forEach(function (r) { partners[r.partner.toLowerCase().replace(/[^a-z0-9]/g, '')] = 1; }); } catch (e) {}
  var pool = pastGuestPool_(), want = {};
  (metros || []).forEach(function (m) { want[m] = 1; });
  var useMetro = Object.keys(want).length > 0;
  var emails = Object.keys(pool).filter(function (em) { return !useMetro || pool[em].m.some(function (m) { return want[m]; }); });
  // CV83: company data from Apollo for everyone's company (cached on the Apollo Company Data tab).
  var company = { map: {}, looked: 0, requests: 0, error: '', missing: 0 };
  try { company = companyDataFor_(emails.map(coDomainOf_).filter(Boolean)); } catch (ce) { company.error = 'Apollo company data: ' + ce.message; Logger.log(company.error); }
  var contacts = [], knownCo = 0;
  emails.forEach(function (em) {
    var p = pool[em];
    var lvl = levelFromTitle_(p.t), co = company.map[coDomainOf_(em)] || null;
    if (co && co.found) knownCo++;
    contacts.push({
      em: em, n: p.n, t: p.t, co: (co && co.found && co.name) || p.co, sen: lvl, m: p.m[0] || '', rn: p.rn, rl: p.rl,
      rev: co && co.rev ? co.rev : 0, ind: co ? (co.vert || []).join(', ') : '',
      aff: !!partners[String(p.co || '').toLowerCase().replace(/[^a-z0-9]/g, '')],  // works for a partner
      icp: icps.filter(function (x) { return x.row && x.row.summary; }).map(function (x) { return sheetIcpCheck_(x.name, x.row.summary, p.t, co); })
    });
  });
  var pulled = icps.map(function (x) { return x.row ? x.row.pulledAt : ''; }).filter(Boolean).sort();
  return {
    ok: true, source: 'sheet', contacts: contacts, categories: [],
    sponsors: icps.filter(function (x) { return x.row; }).map(function (x) { return { name: x.row.partner, categories: [], icp: x.row.summary ? [x.row.summary] : [], status: x.row.status }; }),
    generated_at: pulled.length ? pulled[0] : '', icpSheetUrl: 'https://docs.google.com/spreadsheets/d/' + icpSheetId_() + '/edit',
    company: { people: contacts.length, known: knownCo, looked: company.looked, credits: company.requests, error: company.error, missing: company.missing,
               tabUrl: 'https://docs.google.com/spreadsheets/d/' + CONFIG.CONFIG_SHEET_ID + '/edit' }
  };
}

// ───────────────────────── Company data from Apollo (CV83) ─────────────────────────
/*
 * Stan, 11/11: "Can this read the ICP sheet or what's in Spot and then run this through
 * Apollo?" Each guest's company (from their email domain) is looked up with Apollo's
 * company search, 100 domains per request (1 Apollo credit per request that finds any).
 * What comes back is kept on the "Apollo Company Data" tab of the Config sheet and reused
 * for 60 days, so a rebuild only looks up companies it hasn't seen.
 *
 * Read for each company:
 *   revenue   the team's "Revenue Updated" account field, else Apollo's revenue estimate
 *   platform  the team's "Ecomm Platform" account field (Shopify, Shopify Plus, ...)
 *   country   headquarters country (and state)
 *   SIC/NAICS industry codes, read into rough verticals for "verticals to avoid / target"
 *
 * Anything Apollo doesn't know lets the person through (flagged), except a vertical when
 * the ICP tab says "Industry must match (leave out if unknown)".
 */
var CO_TAB_ = 'Apollo Company Data';
var CO_HEADERS_ = ['Domain', 'Company', 'Revenue', 'Revenue Source', 'Country', 'State', 'Platforms', 'SIC', 'NAICS', 'Verticals', 'Looked Up'];
var CO_FIELD_REVENUE_ = '6ad9274413f6370014282bb7';   // Apollo account field "Revenue Updated"
var CO_FIELD_PLATFORM_ = '6ad927e8f6e7f9002037728c';  // Apollo account field "Ecomm Platform"
var CO_PLATFORM_NAMES_ = { '6ad927e8f6e7f90020377288': 'Shopify', '6ad927e8f6e7f90020377289': 'Shopify Plus', '6ad927e8f6e7f9002037728a': 'Salesforce Commerce Cloud',
  '6ad928f84a7f9a00202abfdb': 'Magento', '6ad931d3e858770014a8e9f8': 'Hydrogen', '6ad931d3e858770014a8e9f9': 'WooCommerce', '6ad931d3e858770014a8e9fa': 'Headless',
  '6ad931d3e858770014a8e9fb': 'Marketplace', '6ada6e6c9ad19d001cc9ee10': 'BigCommerce', '6ae0cb8d4aaba30010b64173': 'Custom', '6ae0cb8d4aaba30010b64174': 'SAP Commerce',
  '6ae0cb8d4aaba30010b64175': 'commercetools' };
var CO_FREEMAIL_ = /^(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mac|aol|proton|protonmail|pm|comcast|verizon|att|sbcglobal|bellsouth|gmx|mail|zoho|hey|fastmail|qq|163)\./i;
var CO_MAX_REQUESTS_ = 10;     // at most 10 Apollo requests (10 credits) per build
var CO_FRESH_DAYS_ = 60;

/** Rough verticals from SIC (4 digits) and NAICS codes. Names follow the ICP tab's wording. */
function coVerticals_(sic, naics) {
  var out = {}, add = function (v) { out[v] = 1; };
  (sic || []).forEach(function (s) {
    var n = Number(String(s).substring(0, 4)); if (!n) return;
    if (n >= 100 && n < 1000) add('Agriculture');
    if (n >= 1500 && n < 1800) add('Construction');
    if (n >= 2000 && n < 2100) { add('Food & Beverage'); add('CPG'); }
    if ((n >= 2200 && n < 2400) || (n >= 3100 && n < 3200) || (n >= 5600 && n < 5700) || n === 5137 || n === 5139) { add('Apparel'); add('Footwear'); }
    if (n === 2844 || n === 5122) { add('Beauty and Cosmetics'); add('CPG'); }
    if (n >= 2830 && n < 2837) { add('Pharmaceuticals'); add('Health and Wellness'); }
    if ((n >= 2500 && n < 2600) || (n >= 5700 && n < 5720) || n === 5023 || n === 5021 || n === 2392) add('Home');
    if (n >= 3940 && n < 3950 || n === 5091 || n === 5941) add('Sports and Outdoors');
    if (n >= 3570 && n < 3700 || n === 5731 || n === 5734 || n === 5065) add('Hardware & Electronics');
    if (n >= 3841 && n < 3846) add('Medical Devices');
    if (n >= 3711 && n < 3800 || n >= 5510 && n < 5600 || n === 5013) add('Automotive');
    if (n >= 4200 && n < 4800) add('Logistics');
    if (n >= 4800 && n < 4900) add('Telecom');
    if (n >= 4900 && n < 5000) add('Utilities');
    if (n >= 5810 && n < 5820 || n >= 7000 && n < 7040) add('Hospitality');
    if (n >= 6000 && n < 6500 || n >= 6700 && n < 6800) add('Finance');
    if (n >= 6300 && n < 6420) add('Insurance');
    if (n >= 6500 && n < 6600) add('Real Estate');
    if (n >= 7310 && n < 7320) add('Marketing & Advertising');
    if (n >= 7370 && n < 7380) add('Software');
    if (n >= 2710 && n < 2780 || n >= 4830 && n < 4842 || n >= 7810 && n < 7830) add('Media');
    if (n >= 8000 && n < 8100) add('Healthcare');
    if (n >= 8200 && n < 8300) add('Education');
    if (n === 8742 || n === 8748) add('Consulting');
    if (n >= 7300 && n < 7400 && n !== 7372 && !(n >= 7310 && n < 7320)) add('Business Services');
    if (n >= 5000 && n < 5200) add('Wholesale');
    if (n >= 5200 && n < 6000) add('Retail');
    if (n >= 2000 && n < 4000) add('Manufacturing');
    if (n === 4724 || n === 4725) add('Travel');
    if (n === 5961) add('E-commerce');
  });
  (naics || []).forEach(function (c) {
    var s = String(c);
    if (/^454|^4551|^44911/.test(s)) add('E-commerce');
    if (/^44|^45/.test(s)) add('Retail');
    if (/^5112|^5132|^5182|^5415/.test(s)) add('Software');
    if (/^5418/.test(s)) add('Marketing & Advertising');
    if (/^5416/.test(s)) add('Consulting');
    if (/^52/.test(s)) add('Finance');
    if (/^62/.test(s)) add('Healthcare');
    if (/^61/.test(s)) add('Education');
    if (/^72/.test(s)) add('Hospitality');
    if (/^3254/.test(s)) add('Pharmaceuticals');
    if (/^3256/.test(s)) add('Beauty and Cosmetics');
    if (/^311|^312/.test(s)) add('Food & Beverage');
    if (/^315|^316|^4483|^4582/.test(s)) add('Apparel');
    if (/^337|^4491|^4492/.test(s)) add('Home');
  });
  // "Retail" or "E-commerce" says how a brand sells, not what it sells. When a product vertical
  // is known, drop those so an ICP that avoids "Retail" doesn't knock out every DTC brand.
  var generic = ['Retail', 'E-commerce', 'Wholesale', 'Manufacturing'];
  if (Object.keys(out).some(function (k) { return generic.indexOf(k) === -1; })) generic.forEach(function (g) { delete out[g]; });
  return Object.keys(out);
}

function coDomainOf_(email) {
  var d = String(email || '').toLowerCase().split('@')[1] || '';
  d = d.replace(/^(mail|email|e|us|corp)\./, '');
  return d && d.indexOf('.') > 0 && !CO_FREEMAIL_.test(d) ? d : '';
}

function coSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID), sh = ss.getSheetByName(CO_TAB_);
  if (!sh) {
    sh = ss.insertSheet(CO_TAB_);
    sh.getRange(1, 1, 1, CO_HEADERS_.length).setValues([CO_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Everything on the tab: { domain: { name, rev, revSrc, country, state, plat:[], sic:[], naics:[], vert:[], at } }. */
function coReadAll_() {
  var sh = coSheet_(), out = {};
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, CO_HEADERS_.length).getValues().forEach(function (r, i) {
    var d = String(r[0] || '').trim().toLowerCase(); if (!d) return;
    var sp = function (v) { return String(v || '').split(/\s*,\s*/).filter(Boolean); };
    out[d] = { row: i + 2, name: String(r[1] || ''), rev: r[2] === '' ? null : Number(r[2]) || null, revSrc: String(r[3] || ''), country: String(r[4] || ''), state: String(r[5] || ''),
               plat: sp(r[6]), sic: sp(r[7]), naics: sp(r[8]), vert: sp(r[9]), at: r[10] instanceof Date ? r[10].getTime() : Date.parse(r[10]) || 0, found: !!String(r[1] || '') };
  });
  return out;
}

/**
 * Company data for these domains, looking up in Apollo only the ones that are missing
 * or older than 60 days (at most 10 requests). Returns { map, looked, requests, error }.
 */
function companyDataFor_(domains) {
  var all = coReadAll_(), now = Date.now(), stale = CO_FRESH_DAYS_ * 86400000;
  var want = []; (domains || []).forEach(function (d) { if (d && want.indexOf(d) === -1) want.push(d); });
  var todo = want.filter(function (d) { return !all[d] || now - all[d].at > stale; });
  var res = { map: all, looked: 0, requests: 0, error: '', missing: 0 };
  if (!todo.length) return res;
  if (!apolloKey_()) { res.error = 'No Apollo key, so revenue, platform and country can\'t be checked.'; return res; }
  var sh = coSheet_(), stamp = new Date();
  for (var i = 0; i < todo.length && res.requests < CO_MAX_REQUESTS_; i += 100) {
    var batch = todo.slice(i, i + 100);
    var r = apolloFetch_('post', '/mixed_companies/search', { q_organization_domains_list: batch, per_page: 100, page: 1 });
    res.requests++;
    if (!r.ok) { res.error = 'Apollo company search: ' + (r.code === 403 ? 'the API key isn\'t allowed to search companies.' : 'error ' + r.code + '.'); break; }
    var found = {};
    ((r.data.accounts || []).concat(r.data.organizations || [])).forEach(function (o) {
      var d = String(o.primary_domain || o.domain || '').toLowerCase().replace(/^www\./, '');
      if (!d || batch.indexOf(d) === -1 || found[d]) return;
      var cf = o.typed_custom_fields || {};
      var mine = Number(cf[CO_FIELD_REVENUE_]) || 0, apo = Number(o.organization_revenue) || 0;
      var plat = (cf[CO_FIELD_PLATFORM_] || []).map(function (id) { return CO_PLATFORM_NAMES_[id] || ''; }).filter(Boolean);
      var sic = o.sic_codes || [], naics = o.naics_codes || [];
      found[d] = [d, o.name || '', mine || apo || '', mine ? 'Revenue Updated' : apo ? 'Apollo estimate' : '', o.organization_country || o.country || '', o.organization_state || o.state || '',
                  plat.join(', '), sic.join(', '), naics.join(', '), coVerticals_(sic, naics).join(', '), stamp];
    });
    var fresh = [];
    batch.forEach(function (d) {
      var row = found[d] || [d, '', '', '', '', '', '', '', '', '', stamp];  // not in Apollo: remembered so it isn't paid for again
      if (all[d]) sh.getRange(all[d].row, 1, 1, CO_HEADERS_.length).setValues([row]);
      else fresh.push(row);
      res.looked++;
    });
    if (fresh.length) sh.getRange(sh.getLastRow() + 1, 1, fresh.length, CO_HEADERS_.length).setValues(fresh);
  }
  res.missing = Math.max(0, todo.length - res.looked);
  if (res.looked) res.map = coReadAll_();
  return res;
}

var CO_EUROPE_ = ['united kingdom', 'ireland', 'france', 'germany', 'spain', 'portugal', 'italy', 'netherlands', 'belgium', 'luxembourg', 'switzerland', 'austria', 'denmark', 'sweden',
  'norway', 'finland', 'iceland', 'poland', 'czech republic', 'czechia', 'slovakia', 'hungary', 'romania', 'bulgaria', 'greece', 'croatia', 'slovenia', 'estonia', 'latvia', 'lithuania', 'malta', 'cyprus'];
function coGeoOk_(geos, country) {
  var c = String(country || '').toLowerCase();
  return geos.some(function (g) {
    g = String(g).toLowerCase().trim();
    if (g === 'us' || g === 'usa' || g === 'united states') return c === 'united states';
    if (g === 'uk' || g === 'united kingdom') return c === 'united kingdom';
    if (g === 'europe' || g === 'eu') return CO_EUROPE_.indexOf(c) !== -1;
    return c === g;
  });
}
function coWords_(s) { return String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
/** True when one of the ICP's vertical names matches one of the company's verticals. */
function coVertHit_(list, vert) {
  var have = vert.map(coWords_);
  return list.some(function (v) {
    var w = coWords_(v).replace(/ and /g, ' ').split(' ').filter(function (x) { return x.length > 2; });
    return have.some(function (h) { return w.some(function (x) { return h.indexOf(x) !== -1; }); });
  });
}

/**
 * Company rules from the ICP tab against Apollo's company data. Returns
 * { ok, r (reason when not ok), unknown: [what couldn't be checked] }.
 */
function coIcpCheck_(S, co) {
  var unknown = [];
  var known = co && co.found;
  if (S.revenueMin) {
    if (!known || !co.rev) unknown.push('revenue');
    else if (co.rev < S.revenueMin) return { ok: false, r: 'below revenue floor', unknown: unknown };
  }
  if ((S.geographies || []).length) {
    if (!known || !co.country) unknown.push('country');
    else if (!coGeoOk_(S.geographies, co.country)) return { ok: false, r: 'outside target geography', unknown: unknown };
  }
  var plats = (S.platforms || []).map(function (p) { return String(p).replace(/\(.*?\)/g, '').trim(); }).filter(function (p) { return p && !/^all platforms$/i.test(p); });
  if (plats.length) {
    if (!known || !(co.plat || []).length) unknown.push('platform');
    else if (!plats.some(function (p) { return co.plat.some(function (q) { return coWords_(q) === coWords_(p) || (coWords_(p) === 'shopify' && /shopify/i.test(q)); }); }))
      return { ok: false, r: 'not on target platform', unknown: unknown };
  }
  var vert = (co && co.vert) || [];
  if ((S.avoid || []).length && vert.length && coVertHit_(S.avoid, vert)) return { ok: false, r: 'avoided industry', unknown: unknown };
  if (S.industriesMustMatch && (S.verticals || []).length) {
    if (!vert.length) { if (/leave out if unknown/i.test(S.other || '')) return { ok: false, r: 'industry unknown', unknown: unknown }; unknown.push('industry'); }
    else if (!coVertHit_(S.verticals, vert)) return { ok: false, r: 'industry not a match', unknown: unknown };
  }
  return { ok: true, r: '', unknown: unknown };
}
