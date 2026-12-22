/**
 * ConfirmedBrands.gs · Privacy-safe "Confirmed Brands Attending" feed.
 *
 * Reads an event's RSVP response sheet (the same sheet guest-list triage uses)
 * and returns only cleaned, deduplicated brand company names. Guest names,
 * emails, titles, and phone numbers never leave this helper.
 *
 * Include a row when RSVP status is confirmed / approved / attending, or when
 * status is blank, the event rsvpMode is open, and the row is not declined,
 * cancelled, waitlisted, or a no-show.
 *
 * Skip Vendor, Agency, Tech, Service Provider, Sponsor, Partner, Storm King
 * Consulting, and junk values such as Test / N/A / None. Type is read from
 * brand/vendor, company-type, and role columns when those exist.
 *
 * Results are cached under perfGen so ?api=event stays fast. ?api=events never
 * opens RSVP spreadsheets.
 */

var CONFIRMED_BRANDS_MAX_ = 16;
var CONFIRMED_BRANDS_CACHE_SECS_ = 1800;

var CONFIRMED_BRANDS_JUNK_ = [
  'n/a', 'na', 'none', 'null', 'nil', 'test', 'testing', 'tbd', 'tba',
  'self', 'self employed', 'self-employed', 'personal', 'me', 'my company',
  '-', '.', 'unknown', 'private', 'confidential'
];

var CONFIRMED_BRANDS_TYPE_EXCLUDE_RE_ = /\b(vendor|agency|tech|service provider|services provider|sponsor|partner|storm king consulting|internal)\b/i;

function confirmedBrandsNorm_(s) {
  return String(s || '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|inc|llc|ltd|co|corp|company|brands?|group|holdings)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanConfirmedBrandName_(raw) {
  var s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/^(?:at|@)\s+/i, '');
  s = s.replace(/,?\s+(?:inc|inc\.|llc|l\.l\.c\.|ltd|ltd\.|co\.|corp|corp\.|corporation|company)$/i, '');
  s = s.replace(/\s*\((?:formerly|fka|prev)[^)]*\)\s*$/i, '');
  if (s.length > 40) return '';
  if (/@|https?:\/\//i.test(s)) return '';
  if (/^\+?[\d\s().-]{7,}$/.test(s)) return '';
  if (s.length > 4 && (s === s.toUpperCase() || s === s.toLowerCase()) && /[a-z]/i.test(s) && !/\./.test(s)) {
    s = s.toLowerCase().replace(/\b([a-z])/g, function (m) { return m.toUpperCase(); });
  }
  return s;
}

function preferConfirmedBrandDisplay_(current, next) {
  if (!current) return next;
  if (!next) return current;
  var curPlain = current === current.toUpperCase() || current === current.toLowerCase();
  var nextPlain = next === next.toUpperCase() || next === next.toLowerCase();
  if (curPlain && !nextPlain) return next;
  return current;
}

function confirmedBrandIsJunk_(name) {
  var raw = String(name || '').trim().toLowerCase();
  var norm = confirmedBrandsNorm_(name);
  var compact = raw.replace(/[^a-z0-9]+/g, '');
  if (!norm) return true;
  if (CONFIRMED_BRANDS_JUNK_.indexOf(raw) !== -1 || CONFIRMED_BRANDS_JUNK_.indexOf(norm) !== -1) return true;
  if (compact === 'na' || compact === 'none' || compact === 'test' || compact === 'testing' || compact === 'tbd' || compact === 'tba') return true;
  if (norm === 'storm king' || norm.indexOf('storm king') === 0) return true;
  if (/^(test|testing)(\s|$)/.test(norm)) return true;
  return false;
}

function confirmedBrandTypeExcluded_(value) {
  var s = String(value || '').trim();
  if (!s) return false;
  if (CONFIRMED_BRANDS_TYPE_EXCLUDE_RE_.test(s)) return true;
  var n = s.toLowerCase();
  return n === 'vendor' || n === 'agency' || n === 'tech' || n === 'sponsor' || n === 'partner';
}

function confirmedBrandStatusExcluded_(status) {
  var s = String(status || '').trim().toLowerCase();
  if (!s) return false;
  return s === 'declined' || s === 'decline' || s === 'cancelled' || s === 'canceled' ||
    s === 'waitlisted' || s === 'waitlist' || s === 'no-show' || s === 'noshow' ||
    s === 'no show' || s === 'pending' || s === 'at capacity' || s === 'rejected';
}

function confirmedBrandStatusIncluded_(status, rsvpMode) {
  var s = String(status || '').trim().toLowerCase();
  if (confirmedBrandStatusExcluded_(s)) return false;
  if (s === 'confirmed' || s === 'approved' || s === 'attending' || s === 'yes' || s === 'confirm') return true;
  if (!s) {
    var mode = String(rsvpMode || 'open').trim().toLowerCase();
    if (typeof normalizeRsvpMode_ === 'function') mode = normalizeRsvpMode_(rsvpMode);
    return mode === 'open';
  }
  return false;
}

function findConfirmedBrandHeader_(headers, names) {
  var list = headers || [];
  for (var n = 0; n < names.length; n++) {
    var want = String(names[n] || '').trim().toLowerCase();
    for (var i = 0; i < list.length; i++) {
      if (String(list[i] || '').trim().toLowerCase() === want) return i;
    }
  }
  return -1;
}

function findConfirmedBrandHeaderContaining_(headers, parts, skipParts) {
  var list = headers || [];
  var skip = skipParts || [];
  for (var i = 0; i < list.length; i++) {
    var h = String(list[i] || '').trim().toLowerCase();
    if (!h) continue;
    var blocked = false;
    for (var s = 0; s < skip.length; s++) {
      if (h.indexOf(skip[s]) !== -1) { blocked = true; break; }
    }
    if (blocked) continue;
    for (var p = 0; p < parts.length; p++) {
      if (h.indexOf(parts[p]) !== -1) return i;
    }
  }
  return -1;
}

function confirmedBrandColumnIndexes_(headers) {
  var h = (headers || []).map(function (x) { return String(x || '').trim().toLowerCase(); });
  var orgIdx = findConfirmedBrandHeader_(h, ['organization', 'company', 'company name', 'org', 'brand', 'organization name', 'organisation']);
  if (orgIdx < 0) orgIdx = findConfirmedBrandHeaderContaining_(h, ['company', 'organization', 'organisation'], ['size', 'revenue', 'url', 'type']);
  var statusIdx = findConfirmedBrandHeader_(h, ['rsvp status', 'status', 'approval status']);
  if (statusIdx < 0 && typeof statusColIndexFromHeaders_ === 'function') statusIdx = statusColIndexFromHeaders_(headers);
  var emailIdx = findConfirmedBrandHeaderContaining_(h, ['email'], []);
  var firstIdx = findConfirmedBrandHeader_(h, ['first name']);
  var lastIdx = findConfirmedBrandHeader_(h, ['last name']);
  var nameIdx = findConfirmedBrandHeader_(h, ['name', 'full name']);
  var typeIdxs = [];
  for (var i = 0; i < h.length; i++) {
    var col = h[i];
    if (!col) continue;
    if (col === 'role' || col === 'type' || col === 'category' || col === 'classification' || col === 'side' ||
        col.indexOf('brand/vendor') !== -1 || col.indexOf('brand or vendor') !== -1 ||
        col.indexOf('company type') !== -1 || col.indexOf('guest type') !== -1 ||
        col.indexOf('attendee type') !== -1 || col.indexOf('organization type') !== -1 ||
        col.indexOf('org type') !== -1) {
      typeIdxs.push(i);
    }
  }
  return {
    org: orgIdx,
    status: statusIdx,
    email: emailIdx,
    first: firstIdx,
    last: lastIdx,
    name: nameIdx,
    types: typeIdxs
  };
}

function confirmedBrandSponsorNorms_(sponsors) {
  var raw = String(sponsors || '');
  if (!raw.trim()) return [];
  return raw.split(/\s*(?:,|;|\||&|\band\b)\s*/i)
    .map(function (x) { return confirmedBrandsNorm_(x); })
    .filter(function (x) { return x && x !== 'none' && x !== 'n a' && x !== 'tbd'; });
}

function confirmedBrandMatchesSponsor_(norm, sponsorNorms) {
  for (var i = 0; i < sponsorNorms.length; i++) {
    if (norm === sponsorNorms[i]) return true;
  }
  return false;
}

function sanitizeConfirmedBrandList_(brands, cap) {
  var max = cap || CONFIRMED_BRANDS_MAX_;
  var seen = {};
  var out = [];
  (brands || []).forEach(function (item) {
    if (typeof item !== 'string' && typeof item !== 'number') return;
    var display = cleanConfirmedBrandName_(item);
    if (!display || confirmedBrandIsJunk_(display)) return;
    if (/@/.test(display)) return;
    var norm = confirmedBrandsNorm_(display);
    if (!norm || seen[norm]) return;
    seen[norm] = true;
    out.push(display);
  });
  out.sort(function (a, b) { return a.toLowerCase().localeCompare(b.toLowerCase()); });
  return out.slice(0, max);
}

/**
 * Pure extractor. `values` is a sheet getValues() grid including the header row.
 * Returns only brand company names.
 */
function extractConfirmedBrandsFromValues_(values, options) {
  var opts = options || {};
  var grid = values || [];
  if (grid.length < 2) return [];
  var headers = grid[0] || [];
  var idx = confirmedBrandColumnIndexes_(headers);
  if (idx.org < 0) return [];

  var latest = {};
  var order = [];
  for (var r = 1; r < grid.length; r++) {
    var row = grid[r] || [];
    var email = idx.email >= 0 ? String(row[idx.email] || '').trim().toLowerCase() : '';
    var guestName = idx.first >= 0
      ? (String(row[idx.first] || '') + ' ' + String(idx.last >= 0 ? row[idx.last] || '' : '')).trim()
      : String(idx.name >= 0 ? row[idx.name] || '' : '').trim();
    var key = email || guestName.toLowerCase() || ('row-' + r);
    if (!latest[key]) order.push(key);
    latest[key] = row;
  }

  var rsvpMode = opts.rsvpMode || 'open';
  var sponsorNorms = confirmedBrandSponsorNorms_(opts.sponsors);
  var brands = {};
  for (var k = 0; k < order.length; k++) {
    var cells = latest[order[k]] || [];
    var status = idx.status >= 0 ? cells[idx.status] : '';
    if (!confirmedBrandStatusIncluded_(status, rsvpMode)) continue;

    var excludedType = false;
    for (var t = 0; t < idx.types.length; t++) {
      if (confirmedBrandTypeExcluded_(cells[idx.types[t]])) { excludedType = true; break; }
    }
    if (excludedType) continue;

    var display = cleanConfirmedBrandName_(cells[idx.org]);
    if (!display || confirmedBrandIsJunk_(display)) continue;
    var norm = confirmedBrandsNorm_(display);
    if (!norm) continue;
    if (confirmedBrandMatchesSponsor_(norm, sponsorNorms)) continue;
    brands[norm] = preferConfirmedBrandDisplay_(brands[norm], display);
  }

  return sanitizeConfirmedBrandList_(Object.keys(brands).map(function (n) { return brands[n]; }), opts.cap || CONFIRMED_BRANDS_MAX_);
}

function showConfirmedBrandsEnabled_(event, content) {
  if (typeof showConfirmedBrands_ === 'function') return showConfirmedBrands_(event, content);
  var c = content || {};
  var ev = event || {};
  var raw = (c.showConfirmedBrands !== undefined && c.showConfirmedBrands !== null && c.showConfirmedBrands !== '')
    ? c.showConfirmedBrands
    : ev.showConfirmedBrands;
  if (raw === undefined || raw === null || raw === '') return true;
  if (raw === false) return false;
  var s = String(raw).trim().toLowerCase();
  return !(s === 'no' || s === 'n' || s === 'false' || s === '0' || s === 'off');
}

function publicConfirmedBrandsPayload_(show, brands) {
  var on = show !== false;
  return {
    showConfirmedBrands: on,
    confirmedBrands: on ? sanitizeConfirmedBrandList_(brands) : []
  };
}

function confirmedBrandsCacheKey_(event) {
  var gen = '';
  try { if (typeof perfGen_ === 'function') gen = perfGen_(); } catch (e) { gen = ''; }
  var slug = String((event && event.eventName) || '').toLowerCase().replace(/[^a-z0-9]/g, '-').substring(0, 80);
  return 'confBrands_' + String(gen || '') + '_' + slug;
}

function confirmedBrandsCacheGet_(key) {
  try {
    if (typeof CacheService === 'undefined') return null;
    var hit = CacheService.getScriptCache().get(key);
    return hit ? JSON.parse(hit) : null;
  } catch (e) {
    return null;
  }
}

function confirmedBrandsCachePut_(key, brands) {
  try {
    if (typeof CacheService === 'undefined') return;
    CacheService.getScriptCache().put(key, JSON.stringify(brands || []), CONFIRMED_BRANDS_CACHE_SECS_);
  } catch (e) {}
}

/**
 * Load confirmed brand names for one event. Never throws. Never returns PII.
 * Opens the RSVP sheet only for this single event.
 */
function getConfirmedBrandsForEvent_(event, content) {
  try {
    if (!event) return [];
    var cacheKey = confirmedBrandsCacheKey_(event);
    var cached = confirmedBrandsCacheGet_(cacheKey);
    if (cached && Array.isArray(cached)) return sanitizeConfirmedBrandList_(cached);

    var sheet = null;
    if (typeof openResponseSheet_ === 'function') sheet = openResponseSheet_(event);
    else if (event.responseSheetUrl && typeof SpreadsheetApp !== 'undefined' && typeof extractSheetId_ === 'function') {
      sheet = SpreadsheetApp.openById(extractSheetId_(event.responseSheetUrl)).getSheets()[0];
    }
    if (!sheet) return [];
    var values = sheet.getDataRange().getValues();
    var rsvpMode = (content && content.rsvpMode) || event.rsvpMode || 'open';
    var brands = extractConfirmedBrandsFromValues_(values, {
      rsvpMode: rsvpMode,
      sponsors: event.sponsors || (content && content.sponsors) || ''
    });
    confirmedBrandsCachePut_(cacheKey, brands);
    return brands;
  } catch (err) {
    try { Logger.log('getConfirmedBrandsForEvent_: ' + err.message); } catch (logErr) {}
    return [];
  }
}

function landingConfirmedBrandsFields_(event, content) {
  var show = showConfirmedBrandsEnabled_(event, content);
  var brands = show ? getConfirmedBrandsForEvent_(event, content) : [];
  return publicConfirmedBrandsPayload_(show, brands);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CONFIRMED_BRANDS_MAX_: CONFIRMED_BRANDS_MAX_,
    confirmedBrandsNorm_: confirmedBrandsNorm_,
    cleanConfirmedBrandName_: cleanConfirmedBrandName_,
    confirmedBrandIsJunk_: confirmedBrandIsJunk_,
    confirmedBrandTypeExcluded_: confirmedBrandTypeExcluded_,
    confirmedBrandStatusIncluded_: confirmedBrandStatusIncluded_,
    confirmedBrandColumnIndexes_: confirmedBrandColumnIndexes_,
    extractConfirmedBrandsFromValues_: extractConfirmedBrandsFromValues_,
    sanitizeConfirmedBrandList_: sanitizeConfirmedBrandList_,
    showConfirmedBrandsEnabled_: showConfirmedBrandsEnabled_,
    publicConfirmedBrandsPayload_: publicConfirmedBrandsPayload_,
    confirmedBrandsCacheKey_: confirmedBrandsCacheKey_,
    getConfirmedBrandsForEvent_: getConfirmedBrandsForEvent_,
    landingConfirmedBrandsFields_: landingConfirmedBrandsFields_
  };
}
