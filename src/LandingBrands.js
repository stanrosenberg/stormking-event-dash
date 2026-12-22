/**
 * LandingBrands.gs · CODE_VERSION 75 · First three + hand-picked brands.
 *
 * CV75 (Stan, 2026-10-23): no revenue ranking. The page shows the FIRST THREE
 * qualifying brands in RSVP order (approved, full-time brand-side), plus any
 * brands staff pick in the LP Editor's "Who's coming" card. Picks live in
 * Config Col AZ (52) "Featured Brands" (comma-separated), in the order picked.
 * Everything else qualifying collapses into "+ N more". The editor gets the
 * full qualifying list (allQualifying) to pick from; the public payload never
 * carries it.
 *
 * CV74 · "Confirmed so far: leaders at …"
 *
 * CV74 (Stan, 2026-10-23): only full-time, brand-side leaders count, and the
 * most senior come first. A guest's company is left off when ANY of these say
 * they're an agency, vendor, consultant or fractional:
 *   1. Their New Member Survey answer (matched on RSVP email) is "Consultant"
 *      or "Vendor or Agency Leader". Sheet id: Script Property
 *      LP_MEMBER_SURVEY_SHEET_ID, else LP_MEMBER_SURVEY_DEFAULT_ID below.
 *   2. Their title reads fractional / consultant / advisor / freelance /
 *      interim / coach / investor / partner / agency / contractor.
 *   3. The company name reads like a services firm (agency, consulting,
 *      advisors, media, marketing, creative, studio, ventures, capital,
 *      partners, solutions, strategy, digital).
 * Script Property LP_BRAND_ALLOW (comma-separated) rescues a real brand that
 * trips rule 3, e.g. "Vincero Collective". Brands are ordered by their most
 * senior attendee (C-suite/founder > VP/Head > Director > others), then by
 * how many of their people are coming.
 * previewLpBrandsForRow (LandingPageSettings.gs) also returns what was left
 * off and why, for the editor only. The public payload never carries it.
 *
 * CV71 · RSVP brand strip for the public LP.
 *
 * Replaces the hand-typed "Confirmed attendees include leaders at X, Y and Z"
 * line (CV57, Config Col L) with an automatic strip of company names pulled
 * from the event's RSVP response sheet.
 *
 * Rules (Stan, 2026-10-23):
 *   - Approved guests only. Uses rowIsAttending_ (Approvals.gs), so blank
 *     status counts as attending (pre-CV59 sheets / no-approval events) and
 *     Pending / Declined / Cancelled never show. Guests flagged Not Approved
 *     in the Enrichment tab are also skipped.
 *   - Names only, no logos.
 *   - On by default; hidden until at least LP_BRANDS_MIN_COUNT brands qualify.
 *   - Never shows the event's own sponsors, Storm King, or placeholder values
 *     like "Self" / "N/A" / "Stealth".
 *
 * Per-event controls (Config sheet, run setupLpBrandColumns() once to add the
 * headers):
 *   Col AS "RSVP Brands on LP"  blank or Yes = on, No = off.
 *   Col AT "Hide Brands on LP"  comma-separated names to leave off this LP
 *                               (vendors, agencies, anyone who asked).
 * Global control (Script Property, optional):
 *   LP_BRAND_EXCLUDE            comma-separated names to leave off every LP.
 *
 * Results are cached 10 minutes per event, so a newly approved guest shows up
 * on the LP within 10 minutes. Run clearLpBrandCache() to force it sooner.
 */

var LP_BRANDS_MIN_COUNT = 3;   // strip stays hidden below this
var LP_BRANDS_MAX_SHOWN = 14;  // the rest collapse into "+ N more"
var LP_BRANDS_CACHE_SECS = 600;
var LP_BRANDS_COL_TOGGLE = 45; // AS
var LP_BRANDS_COL_HIDE = 46;   // AT
var LP_BRANDS_COL_FEATURED = 52; // AZ  Featured Brands (CV75)
var LP_BRANDS_AUTO_COUNT = 3;
var LP_MEMBER_SURVEY_DEFAULT_ID = '1nzxIoV-_UBmD6PuPbw0GYI3BPfaC5G8VhUZHUBtbpZA'; // New Member Survey (Responses)

var LP_NON_BRAND_TITLE_RE_ = /\b(fractional|consultant|consulting|advisor|adviser|advisory|freelance|freelancer|contractor|interim|coach|investor|partner|agency|independent)\b/i;
var LP_NON_BRAND_COMPANY_RE_ = /\b(agency|consulting|consultancy|consultants?|advisors|advisory|media|marketing|creative|studios?|ventures|capital|partners|solutions|strategy|strategies|digital)\b/i;

/** 5 = C-suite/founder/president, 4 = VP/Head/GM, 3 = Director, 2 = Sr Mgr/Lead, 1 = other. */
function titleSeniority_(title) {
  var t = String(title || '').toLowerCase();
  if (!t) return 1;
  if (/\b(chief|ceo|cmo|coo|cfo|cto|cdo|cgo|cro|cco|president|founder|co-founder|cofounder|owner|evp|svp)\b/.test(t)) return 5;
  if (/\b(vp|vice president|head of|general manager|gm)\b/.test(t)) return 4;
  if (/\bdirector\b/.test(t)) return 3;
  if (/\b(senior manager|sr\.? manager|lead|principal)\b/.test(t)) return 2;
  return 1;
}

/** email -> survey category ("consultant", "vendor or agency leader", …). Cached 6h. */
function memberSurveyCategories_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('lpSurveyCats');
  if (hit) return JSON.parse(hit);
  var map = {};
  try {
    var id = PropertiesService.getScriptProperties().getProperty('LP_MEMBER_SURVEY_SHEET_ID') || LP_MEMBER_SURVEY_DEFAULT_ID;
    var values = SpreadsheetApp.openById(id).getSheets()[0].getDataRange().getValues();
    var h = values[0].map(function (x) { return String(x || '').toLowerCase(); });
    var catIdx = -1, emailIdx = -1;
    for (var i = 0; i < h.length; i++) {
      if (catIdx < 0 && h[i].indexOf('best describes you') !== -1) catIdx = i;
      if (emailIdx < 0 && h[i].indexOf('email') !== -1) emailIdx = i;
    }
    if (catIdx >= 0 && emailIdx >= 0) {
      for (var r = 1; r < values.length; r++) {
        var em = String(values[r][emailIdx] || '').trim().toLowerCase().split(/\s+/)[0];
        var cat = String(values[r][catIdx] || '').trim().toLowerCase();
        if (em.indexOf('@') > 0 && cat) map[em] = cat; // latest answer wins
      }
    }
  } catch (e) {
    Logger.log('memberSurveyCategories_: ' + e.message); // no access → rules 2 and 3 still apply
  }
  try { cache.put('lpSurveyCats', JSON.stringify(map), 21600); } catch (e2) {}
  return map;
}

/** '' when the guest counts as brand-side, else a short reason for the editor. */
function nonBrandReason_(company, title, email, surveyCats, allowNorms) {
  var cat = surveyCats[String(email || '').toLowerCase()] || '';
  if (cat === 'consultant') return 'consultant (member survey)';
  if (cat.indexOf('vendor') === 0 || cat.indexOf('agency') !== -1) return 'vendor/agency (member survey)';
  if (LP_NON_BRAND_TITLE_RE_.test(String(title || ''))) return 'title: ' + String(title).trim();
  if (allowNorms.indexOf(normBrand_(company)) === -1 && LP_NON_BRAND_COMPANY_RE_.test(String(company || ''))) return 'company name reads as a services firm';
  return '';
}

// Values guests type that are not a brand.
var LP_BRANDS_JUNK_ = [
  'n/a', 'na', 'none', 'self', 'self-employed', 'self employed', 'freelance',
  'freelancer', 'independent', 'consultant', 'consulting', 'stealth',
  'stealth startup', 'confidential', 'retired', 'tbd', 'various', '-', '.',
  'unemployed', 'between roles', 'personal', 'me', 'my company'
];

/**
 * Public entry point used by getLandingData_. Never throws: any failure
 * returns an empty list so the LP renders exactly as it did pre-CV71.
 * @return {{names: string[], total: number}}
 */
function getLpRsvpBrands_(event) {
  var empty = { names: [], total: 0 };
  try {
    if (!event || !event.eventName) return empty;
    var slug = String(event.eventName).toLowerCase().replace(/[^a-z0-9]/g, '-');
    var cache = CacheService.getScriptCache();
    var cacheKey = 'lpBrands_' + slug;
    var hit = cache.get(cacheKey);
    if (hit) return JSON.parse(hit);

    var result = computeLpRsvpBrands_(event);
    try { cache.put(cacheKey, JSON.stringify(result), LP_BRANDS_CACHE_SECS); } catch (cErr) {}
    return result;
  } catch (err) {
    Logger.log('getLpRsvpBrands_ error: ' + err.message);
    return empty;
  }
}

function computeLpRsvpBrands_(event, includeScreened) {
  var empty = { names: [], total: 0 };

  // Per-event controls (AS / AT). Read directly so getEventsFromConfig_lite_
  // doesn't need to change shape.
  var hideList = [];
  var featuredList = [];
  if (event.row) {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var cfg = ss.getSheetByName('Config');
    if (cfg && cfg.getLastColumn() >= LP_BRANDS_COL_TOGGLE) {
      var ctl = cfg.getRange(event.row, LP_BRANDS_COL_TOGGLE, 1, 2).getValues()[0];
      var toggle = String(ctl[0] || '').trim().toLowerCase();
      if (toggle === 'no' || toggle === 'off' || toggle === 'false' || toggle === 'n') return empty;
      hideList = splitBrandList_(ctl[1]);
    }
    if (cfg && cfg.getLastColumn() >= LP_BRANDS_COL_FEATURED) {
      featuredList = splitBrandList_(cfg.getRange(event.row, LP_BRANDS_COL_FEATURED).getValue());
    }
  }
  if (!event.responseSheetUrl) return empty;

  var sheet = SpreadsheetApp.openById(extractSheetId_(event.responseSheetUrl)).getSheets()[0];
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return empty;

  var headers = data[0].map(function (h) { return String(h || '').trim().toLowerCase(); });
  var orgIdx = findBrandHeader_(headers, ['organization', 'company', 'company name', 'org', 'brand', 'organization name']);
  if (orgIdx < 0) orgIdx = findBrandHeaderContaining_(headers, ['company', 'organization', 'organisation']);
  if (orgIdx < 0) return empty; // legacy "Title + Org" combined sheets: can't split reliably

  var emailIdx = findBrandHeader_(headers, ['email', 'work email']);
  if (emailIdx < 0) emailIdx = findBrandHeaderContaining_(headers, ['email']);
  var firstIdx = findBrandHeader_(headers, ['first name']);
  var lastIdx = findBrandHeader_(headers, ['last name']);
  var nameIdx = findBrandHeader_(headers, ['name', 'full name']);
  var titleIdx = findBrandHeader_(headers, ['title', 'job title', 'role', 'position']);
  if (titleIdx < 0) titleIdx = findBrandHeaderContaining_(headers, ['title']);
  var statusIdx = statusColIndexFromHeaders_(data[0]);

  // Latest row per guest wins (a re-submitted RSVP replaces the earlier one).
  var latest = {};
  var order = [];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var guestName = firstIdx >= 0
      ? (String(row[firstIdx] || '') + ' ' + String(lastIdx >= 0 ? row[lastIdx] || '' : '')).trim()
      : String(nameIdx >= 0 ? row[nameIdx] || '' : '').trim();
    var email = emailIdx >= 0 ? String(row[emailIdx] || '').trim().toLowerCase() : '';
    var key = email || guestName.toLowerCase();
    if (!key) continue;
    if (!latest[key]) order.push(key);
    latest[key] = { row: row, guestName: guestName };
  }

  // Enrichment "Not Approved" flags (Guest List curation), keyed by name.
  var enrichment = {};
  try { enrichment = getEnrichmentData_(event.eventName) || {}; } catch (eErr) { enrichment = {}; }

  var excludes = buildBrandExcludes_(event, hideList);
  var junk = LP_BRANDS_JUNK_.map(normBrand_);
  var surveyCats = memberSurveyCategories_();
  var allowNorms = [];
  try {
    allowNorms = splitBrandList_(PropertiesService.getScriptProperties().getProperty('LP_BRAND_ALLOW') || '').map(normBrand_);
  } catch (aErr) {}
  var screened = {}; // norm -> { name, reason } (editor only)
  var brands = {};   // normKey -> { name, count, first, seniority }
  for (var k = 0; k < order.length; k++) {
    var g = latest[order[k]];
    if (!rowIsAttending_(g.row, statusIdx)) continue;
    var en = enrichment[g.guestName.toLowerCase().trim()];
    if (en && en.notApproved) continue;

    var display = cleanBrandName_(g.row[orgIdx]);
    if (!display) continue;
    var norm = normBrand_(display);
    if (!norm || junk.indexOf(norm) !== -1) continue;
    if (isExcludedBrand_(norm, excludes)) continue;

    var title = titleIdx >= 0 ? String(g.row[titleIdx] || '') : '';
    var reason = nonBrandReason_(display, title, order[k].indexOf('@') > 0 ? order[k] : '', surveyCats, allowNorms);
    if (reason) {
      if (!screened[norm]) screened[norm] = { name: display, reason: reason };
      continue;
    }

    if (!brands[norm]) brands[norm] = { name: display, count: 0, first: k, seniority: 0 };
    brands[norm].count++;
    brands[norm].seniority = Math.max(brands[norm].seniority, titleSeniority_(title));
  }

  // A company that has a brand-side guest isn't "screened" just because a
  // second guest from it tripped a rule.
  Object.keys(brands).forEach(function (n) { delete screened[n]; });

  // CV75: RSVP order. First three are automatic; staff picks follow.
  var list = Object.keys(brands).map(function (n) { var b = brands[n]; b.norm = n; return b; });
  list.sort(function (a, b) { return a.first - b.first; });
  var auto = list.slice(0, LP_BRANDS_AUTO_COUNT);
  var shown = auto.slice();
  featuredList.forEach(function (f) {
    var fn = normBrand_(f);
    var hit = list.filter(function (b) { return b.norm === fn; })[0];
    if (hit && shown.indexOf(hit) === -1) shown.push(hit);
  });
  var names = shown.map(function (b) { return b.name; });
  var screenedList = Object.keys(screened).map(function (n) { return screened[n]; });

  var out = (list.length < LP_BRANDS_MIN_COUNT)
    ? { names: [], total: 0, qualifying: list.length }
    : { names: names.slice(0, LP_BRANDS_MAX_SHOWN), total: list.length };
  if (includeScreened) {
    out.screened = screenedList;
    // Editor only: every qualifying brand, in RSVP order, with its state.
    out.allQualifying = list.map(function (b, i) {
      return { name: b.name, auto: i < LP_BRANDS_AUTO_COUNT, featured: shown.indexOf(b) !== -1 && i >= LP_BRANDS_AUTO_COUNT, people: b.count };
    });
  }
  return out;
}

function buildBrandExcludes_(event, hideList) {
  var ex = ['storm king', 'storm king consulting', 'storm king exec network'];
  // Sponsor cell may read "Bronco Run & Spendback", so it also splits on & / and.
  splitBrandList_(event.sponsors, true).forEach(function (s) { ex.push(s); });
  hideList.forEach(function (s) { ex.push(s); });
  try {
    var globalList = PropertiesService.getScriptProperties().getProperty('LP_BRAND_EXCLUDE') || '';
    splitBrandList_(globalList).forEach(function (s) { ex.push(s); });
  } catch (pErr) {}
  return ex.map(normBrand_).filter(function (s) { return s; });
}

/** Exact match, or one name fully contains the other as whole words
 *  ("Chord" hides "Chord Commerce"; "Ro" does not hide "Rothy's"). */
function isExcludedBrand_(norm, excludes) {
  for (var i = 0; i < excludes.length; i++) {
    var x = excludes[i];
    if (norm === x) return true;
    if ((' ' + norm + ' ').indexOf(' ' + x + ' ') !== -1) return true;
    if ((' ' + x + ' ').indexOf(' ' + norm + ' ') !== -1 && norm.length >= 4) return true;
  }
  return false;
}

function splitBrandList_(s, alsoAmpersand) {
  if (!s) return [];
  var re = alsoAmpersand ? /\s*(?:,|;|\||&|\band\b)\s*/i : /\s*(?:,|;|\|)\s*/;
  return String(s).split(re)
    .map(function (x) { return x.trim(); })
    .filter(function (x) { return x; });
}

/** Tidy what the guest typed, keeping their casing ("Supergoop!", "e.l.f."). */
function cleanBrandName_(raw) {
  var s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/^(?:at|@)\s+/i, '');
  s = s.replace(/,?\s+(?:inc|inc\.|llc|l\.l\.c\.|ltd|ltd\.|co\.|corp|corp\.|corporation|company)$/i, '');
  s = s.replace(/\s*\((?:formerly|fka|prev)[^)]*\)\s*$/i, '');
  if (s.length > 40) return '';                 // a sentence, not a brand
  if (/@|https?:\/\//i.test(s)) return '';   // an email or URL, not a brand name
  // ALL-CAPS or all-lowercase long names read as shouting / sloppy: title-case them.
  if (s.length > 4 && (s === s.toUpperCase() || s === s.toLowerCase()) && /[a-z]/i.test(s) && !/\./.test(s)) {
    s = s.toLowerCase().replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); });
  }
  return s;
}

function normBrand_(s) {
  return String(s || '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|inc|llc|ltd|co|corp|company|brands?|group|holdings)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findBrandHeader_(headers, names) {
  for (var n = 0; n < names.length; n++) {
    var i = headers.indexOf(names[n]);
    if (i !== -1) return i;
  }
  return -1;
}

function findBrandHeaderContaining_(headers, parts) {
  for (var i = 0; i < headers.length; i++) {
    for (var p = 0; p < parts.length; p++) {
      if (headers[i].indexOf(parts[p]) !== -1 && headers[i].indexOf('size') === -1 &&
          headers[i].indexOf('revenue') === -1 && headers[i].indexOf('url') === -1) return i;
    }
  }
  return -1;
}

/** One-time setup: adds the AS / AT headers to Config if they're empty. */
function setupLpBrandColumns() {
  var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
  ensureLpColumns_(sheet);
  var h = sheet.getRange(1, LP_BRANDS_COL_TOGGLE, 1, 2).getValues()[0];
  if (!h[0]) sheet.getRange(1, LP_BRANDS_COL_TOGGLE).setValue('RSVP Brands on LP');
  if (!h[1]) sheet.getRange(1, LP_BRANDS_COL_HIDE).setValue('Hide Brands on LP');
  sheet.getRange(1, LP_BRANDS_COL_TOGGLE).setNote('Blank or Yes = show the "who\'s coming" brand strip on this event\'s landing page (needs 3+ approved brands). No = never show it.');
  sheet.getRange(1, LP_BRANDS_COL_HIDE).setNote('Comma-separated company names to leave off this event\'s landing page.');
}

/** Clear cached brand lists so LP changes show immediately. */
function clearLpBrandCache() {
  var events = getEventsFromConfig_lite_();
  var keys = events.map(function (e) {
    return 'lpBrands_' + String(e.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
  });
  CacheService.getScriptCache().removeAll(keys);
}

/** Editor helper: log what an event's LP would show. Set the slug and run. */
function previewLpBrands() {
  var slug = 'replace-with-event-slug';
  var ev = getEventByIdLite_(slug);
  Logger.log(ev ? JSON.stringify(computeLpRsvpBrands_(ev), null, 2) : 'No event for slug ' + slug);
}
