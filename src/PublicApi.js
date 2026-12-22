/**
 * PublicApi.gs · Read-only JSON for an external fast front-end.
 *
 * GET  ?api=events
 * GET  ?api=event&slug=<slug-or-key>   (also &event=, optional &preview=)
 * POST action=rsvp / api=rsvp / JSON { api: "rsvp", slug|event, ... }
 *
 * The events directory is built from the cached Config list plus one
 * Event Content sheet read. It never opens Drive or a Google Doc.
 * Single-event reads reuse landingDataCached_ / getLandingData_ and the
 * same Draft/Published + preview-token gate as doGetLanding_. RSVP writes
 * delegate to submitRSVP after the slug resolver finds the event.
 */

function publicApiJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function servePublicApiGet_(e) {
  var params = (e && e.parameter) || {};
  var api = String(params.api || '').trim().toLowerCase();
  try {
    if (api === 'events') return publicApiJson_(buildPublicEventsList_(null, null, params));
    if (api === 'event') return publicApiJson_(buildPublicEventDetail_(params));
    return publicApiJson_({ ok: false, error: 'not_found' });
  } catch (err) {
    Logger.log('PublicApi GET error: ' + err.message);
    return publicApiJson_({ ok: false, error: 'not_found' });
  }
}

function publicApiSponsorFree_(sponsors) {
  if (typeof eventHasSponsors_ === 'function') return !eventHasSponsors_(sponsors);
  return !String(sponsors || '').trim();
}

function publicApiDateDisplay_(isoDate) {
  if (!isoDate) return '';
  try {
    var d = new Date(String(isoDate).substring(0, 10) + 'T12:00:00');
    if (isNaN(d.getTime())) return String(isoDate);
    if (typeof Utilities !== 'undefined' && typeof Session !== 'undefined') {
      return Utilities.formatDate(d, Session.getScriptTimeZone(), 'EEEE, MMMM d, yyyy');
    }
    return d.toDateString();
  } catch (e) {
    return String(isoDate);
  }
}

function publicApiTimeDisplay_(event) {
  var ev = event || {};
  var time = '';
  if (ev.startTime && ev.endTime && typeof formatTimeForDisplay_ === 'function') {
    time = formatTimeForDisplay_(ev.startTime) + ' – ' + formatTimeForDisplay_(ev.endTime);
  } else if (ev.startTime && typeof formatTimeForDisplay_ === 'function') {
    time = formatTimeForDisplay_(ev.startTime);
  } else if (ev.timeDisplay) {
    time = ev.timeDisplay;
  }
  if (time && ev.timezone) time += ' ' + ev.timezone;
  return time;
}

function publicApiSummary_(event, landing) {
  var ev = event || {};
  var data = landing || {};
  var text = String(ev.websiteBlurb || data.aboutEvent || ev.eventTopic || data.eventTopic || '').replace(/\s+/g, ' ').trim();
  if (text.length > 220) text = text.substring(0, 217).replace(/\s+\S*$/, '') + '...';
  return text;
}

function publicEventListItem_(event, landing) {
  var ev = event || {};
  var data = landing || {};
  var slug = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(ev) : String(ev.eventName || '');
  var item = {
    slug: slug,
    eventKey: ev.eventName || '',
    displayName: ev.externalEventName || data.externalEventName || ev.eventName || '',
    date: ev.eventDate || data.eventDate || '',
    dateDisplay: publicApiDateDisplay_(ev.eventDate || data.eventDate),
    time: publicApiTimeDisplay_(ev) || data.timeDisplay || '',
    city: ev.city || data.city || '',
    venue: ev.venue || data.venue || '',
    venueAddress: data.venueAddress || ev.venueAddress || '',
    sponsors: ev.sponsors || data.sponsors || '',
    sponsorFree: publicApiSponsorFree_(ev.sponsors || data.sponsors),
    summary: publicApiSummary_(ev, data),
    capacity: Number(ev.targetAttendees) || 0,
    heroImageUrl: (typeof publicHeroImageUrl_ === 'function')
      ? publicHeroImageUrl_(ev, data)
      : (data.heroImageUrl || data.venueImageUrl || ''),
    archived: !!(ev.archived || data.archived),
    hiddenFromDirectory: !!(ev.hiddenFromDirectory || data.hiddenFromDirectory || (typeof eventIsHiddenFromDirectory_ === 'function' && eventIsHiddenFromDirectory_(ev, data))),
    hideVenueUntilConfirmed: !!(ev.hideVenueUntilConfirmed || data.hideVenueUntilConfirmed),
    rsvpMode: data.rsvpMode || ev.rsvpMode || 'open',
    theme: data.theme || ((typeof serializeTheme_ === 'function') ? serializeTheme_(data, ev) : null)
  };
  if (item.hideVenueUntilConfirmed && typeof redactPublicVenue_ === 'function') {
    redactPublicVenue_(item, ev, data);
  }
  return item;
}

function landingIsPublished_(landing) {
  var status = landing && (landing.lpStatus || landing._lpStatus);
  if (typeof landingPublishStatus_ === 'function') {
    return landingPublishStatus_({ _lpStatus: status }) !== 'draft';
  }
  return String(status || '').toLowerCase() !== 'draft';
}

var PUBLIC_EVENTS_LIST_TTL_ = 1800;
var PUBLIC_EVENTS_CACHE_CHUNK_ = 90000;
var _publicEventsListMemo = null;

function publicEventsListCacheKey_(gen) {
  return 'pubEvents_' + String(gen || '');
}

function publicEventsCacheFits_(serialized) {
  if (typeof perfValueFitsCache_ === 'function') return perfValueFitsCache_(serialized);
  return typeof serialized === 'string' && serialized.length > 0 && serialized.length < 95000;
}

function publicEventsListCacheGet_(key) {
  try {
    if (typeof CacheService === 'undefined') return null;
    var cache = CacheService.getScriptCache();
    var whole = cache.get(key);
    if (whole) return JSON.parse(whole);
    var n = parseInt(cache.get(key + '_n') || '0', 10);
    if (!n) return null;
    var joined = '';
    for (var i = 0; i < n; i++) {
      var part = cache.get(key + '_' + i);
      if (!part) return null;
      joined += part;
    }
    return joined ? JSON.parse(joined) : null;
  } catch (e) {
    return null;
  }
}

function publicEventsListCachePut_(key, payload, ttl) {
  try {
    if (typeof CacheService === 'undefined' || !payload) return false;
    var cache = CacheService.getScriptCache();
    var serialized = JSON.stringify(payload);
    var life = ttl || PUBLIC_EVENTS_LIST_TTL_;
    if (publicEventsCacheFits_(serialized)) {
      cache.put(key, serialized, life);
      try { cache.remove(key + '_n'); } catch (e0) {}
      return true;
    }
    var n = Math.ceil(serialized.length / PUBLIC_EVENTS_CACHE_CHUNK_);
    for (var i = 0; i < n; i++) {
      cache.put(key + '_' + i, serialized.substring(i * PUBLIC_EVENTS_CACHE_CHUNK_, (i + 1) * PUBLIC_EVENTS_CACHE_CHUNK_), life);
    }
    cache.put(key + '_n', String(n), life);
    try { cache.remove(key); } catch (e1) {}
    return true;
  } catch (e) {
    return false;
  }
}

/** Directory fields only. Preview tokens and private Event Content stay out. */
function eventContentDirectoryFields_(content) {
  var c = content || {};
  var theme = (typeof serializeTheme_ === 'function') ? serializeTheme_(c, {}) : null;
  return {
    _lpStatus: c._lpStatus || c.lpStatus || '',
    aboutEvent: c.aboutEvent || '',
    venueAddress: c.venueAddress || '',
    venueImageUrl: c.venueImageUrl || '',
    heroImageUrl: c.heroImageUrl || c.venueImageUrl || '',
    eventTopic: c.eventTopic || '',
    hideVenueUntilConfirmed: !!(c.hideVenueUntilConfirmed === true || /^(yes|y|true|1|on)$/i.test(String(c.hideVenueUntilConfirmed || ''))),
    rsvpMode: c.rsvpMode || 'open',
    archived: !!(c.archived === true || c.Archived === true || /^(yes|y|true|1|on|archived)$/i.test(String(c.Archived || c.archived || ''))),
    hiddenFromDirectory: !!(c.hiddenFromDirectory === true || c['Hide from Public Directory'] === true || /^(yes|y|true|1|on)$/i.test(String(c['Hide from Public Directory'] || c.hiddenFromDirectory || ''))),
    themePreset: c.themePreset || '',
    accentColor: c.accentColor || '',
    surfaceColor: c.surfaceColor || '',
    eyebrowBadge: c.eyebrowBadge || '',
    ctaLabel: c.ctaLabel || '',
    vibeNote: c.vibeNote || '',
    theme: theme
  };
}

/**
 * Build a name -> directory-fields map from Event Content sheet values.
 * Pass rows that start at the first data row (no header).
 */
function eventContentDirectoryMapFromValues_(values, headers) {
  var map = {};
  var rows = values || [];
  for (var i = 0; i < rows.length; i++) {
    var name = String((rows[i] && rows[i][0]) || '').trim();
    if (!name) continue;
    var parsed = null;
    try { parsed = rows[i][1] ? JSON.parse(rows[i][1]) : null; } catch (e) { parsed = null; }
    if (headers && typeof overlayEventContentColumns_ === 'function') {
      parsed = overlayEventContentColumns_(parsed || {}, headers, rows[i]);
    }
    map[name] = eventContentDirectoryFields_(parsed);
  }
  return map;
}

function lookupEventContentDirectory_(contentMap, eventName) {
  if (!contentMap || !eventName) return {};
  var hit = contentMap[eventName];
  if (!hit && contentMap[String(eventName).trim()]) hit = contentMap[String(eventName).trim()];
  if (!hit) return {};
  if (hit.content && typeof hit.content === 'object') return eventContentDirectoryFields_(hit.content);
  return eventContentDirectoryFields_(hit);
}

/** One Event Content sheet read for the whole directory. Never opens Drive. */
function loadEventContentDirectoryMap_() {
  var map = {};
  try {
    if (typeof SpreadsheetApp === 'undefined' || typeof CONFIG === 'undefined' || !CONFIG.CONFIG_SHEET_ID) return map;
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Event Content');
    if (!sheet || sheet.getLastRow() < 2) return map;
    var lastCol = Math.max(sheet.getLastColumn(), 2);
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, lastCol).getValues();
    map = eventContentDirectoryMapFromValues_(data, headers);
  } catch (e) {
    map = {};
  }
  return map;
}

function publicEventDirectoryData_(event, content) {
  var ev = event || {};
  var c = eventContentDirectoryFields_(content);
  var lp = ev.lpConfig || {};
  var status = 'published';
  if (typeof landingPublishStatus_ === 'function') status = landingPublishStatus_(c);
  else if (String(c._lpStatus || '').toLowerCase() === 'draft') status = 'draft';
  return {
    lpStatus: status,
    venueImageUrl: c.heroImageUrl || lp.venueImageUrl || ev.venueImageUrl || c.venueImageUrl || '',
    heroImageUrl: c.heroImageUrl || lp.venueImageUrl || ev.venueImageUrl || c.venueImageUrl || '',
    aboutEvent: c.aboutEvent || '',
    venueAddress: c.venueAddress || ev.venueAddress || lp.venueAddress || '',
    eventTopic: ev.eventTopic || c.eventTopic || '',
    externalEventName: ev.externalEventName || '',
    eventDate: ev.eventDate || '',
    timeDisplay: ev.timeDisplay || '',
    city: ev.city || '',
    venue: ev.venue || '',
    sponsors: ev.sponsors || '',
    hideVenueUntilConfirmed: !!c.hideVenueUntilConfirmed,
    rsvpMode: c.rsvpMode || 'open',
    archived: !!(ev.archived || c.archived),
    hiddenFromDirectory: !!(ev.hiddenFromDirectory || c.hiddenFromDirectory),
    theme: c.theme || null
  };
}

function publicLandingVisible_(landing, preview) {
  if (typeof landingIsVisible_ === 'function') {
    return landingIsVisible_(
      { _lpStatus: landing && landing.lpStatus, _lpPreviewToken: landing && landing.lpPreviewToken },
      preview
    );
  }
  if (landingIsPublished_(landing)) return true;
  return !!(landing && landing.lpPreviewToken && String(preview || '') === String(landing.lpPreviewToken));
}

function sanitizePublicLanding_(landing) {
  var data = landing || {};
  var out = {};
  Object.keys(data).forEach(function (k) {
    if (k === 'lpPreviewToken' || k === '_lpPreviewToken' || k === '_perf') return;
    out[k] = data[k];
  });
  out.sponsorFree = publicApiSponsorFree_(data.sponsors);
  out.questions = data.questions || [];
  out.ogTitle = data.ogTitle || '';
  out.ogDescription = data.ogDescription || '';
  out.ogImage = data.ogImage || '';
  out.ogUrl = data.ogUrl || '';
  if (!out.theme && typeof serializeTheme_ === 'function') out.theme = serializeTheme_(data, data);
  if (typeof parseHighlights_ === 'function') out.highlights = parseHighlights_(data);
  else if (!out.highlights) out.highlights = { perkChips: [], timelineStops: [], inTheRoom: [], galleryImageUrls: [] };
  if (typeof eventIsArchived_ === 'function') out.archived = eventIsArchived_(data, data);
  if (typeof eventIsHiddenFromDirectory_ === 'function') out.hiddenFromDirectory = eventIsHiddenFromDirectory_(data, data);
  else out.hiddenFromDirectory = !!(data.hiddenFromDirectory || data['Hide from Public Directory']);
  if (out.hideVenueUntilConfirmed && typeof redactPublicVenue_ === 'function') {
    redactPublicVenue_(out, data, data);
  }
  var showBrands = (typeof showConfirmedBrands_ === 'function')
    ? showConfirmedBrands_(data, data)
    : !(data.showConfirmedBrands === false || /^(no|n|false|0|off)$/i.test(String(data.showConfirmedBrands || '')));
  var brands = [];
  if (showBrands) {
    if (typeof sanitizeConfirmedBrandList_ === 'function') brands = sanitizeConfirmedBrandList_(data.confirmedBrands);
    else if (Array.isArray(data.confirmedBrands)) {
      brands = data.confirmedBrands.filter(function (name) { return typeof name === 'string' && name && name.indexOf('@') === -1; }).slice(0, 16);
    }
  }
  out.showConfirmedBrands = !!showBrands;
  out.confirmedBrands = brands;
  return out;
}

function publicApiWantsArchived_(params) {
  var p = params || {};
  var raw = String(p.includeArchived || p.include_archived || p.archived || '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'all';
}

function publicApiWantsHidden_(params) {
  var p = params || {};
  var raw = String(p.includeHidden || p.include_hidden || p.hidden || '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'all';
}

function publicEventsListCacheSuffix_(includeArchived, includeHidden) {
  var suffix = '';
  if (includeArchived) suffix += '_all';
  if (includeHidden) suffix += '_hidden';
  return suffix;
}

function buildPublicEventsList_(events, contentMap, params) {
  var includeArchived = publicApiWantsArchived_(params);
  var includeHidden = publicApiWantsHidden_(params);
  var production = !events && !contentMap;
  var gen = '';
  try { if (typeof perfGen_ === 'function') gen = perfGen_(); } catch (genErr) { gen = ''; }
  var cacheKey = publicEventsListCacheKey_(gen) + publicEventsListCacheSuffix_(includeArchived, includeHidden);

  if (production) {
    if (_publicEventsListMemo && _publicEventsListMemo.key === cacheKey && _publicEventsListMemo.payload) {
      return _publicEventsListMemo.payload;
    }
    var cached = publicEventsListCacheGet_(cacheKey);
    if (cached && cached.ok && Array.isArray(cached.events)) {
      _publicEventsListMemo = { key: cacheKey, payload: cached };
      return cached;
    }
  }

  var list = events;
  if (!list) {
    list = (typeof eventsLiteCached_ === 'function') ? eventsLiteCached_() : [];
  }
  var map = contentMap;
  if (!map) map = loadEventContentDirectoryMap_();

  var items = [];
  for (var i = 0; i < list.length; i++) {
    var ev = list[i];
    if (!ev || !ev.eventName) continue;
    var content = lookupEventContentDirectory_(map, ev.eventName);
    var directory = publicEventDirectoryData_(ev, content);
    if (!landingIsPublished_(directory)) continue;
    if (!includeArchived && (ev.archived || directory.archived)) continue;
    if (!includeHidden && (ev.hiddenFromDirectory || directory.hiddenFromDirectory)) continue;
    items.push(publicEventListItem_(ev, directory));
  }
  items.sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
  var payload = {
    ok: true,
    generatedAt: new Date().toISOString(),
    events: items
  };

  if (production) {
    publicEventsListCachePut_(cacheKey, payload, PUBLIC_EVENTS_LIST_TTL_);
    _publicEventsListMemo = { key: cacheKey, payload: payload };
  }
  return payload;
}

function publicApiEventKeyFromParams_(params) {
  var p = params || {};
  return String(p.slug || p.event || '').trim();
}

function buildPublicEventDetail_(params, events, landingLoader) {
  var key = publicApiEventKeyFromParams_(params);
  if (!key) return { ok: false, error: 'not_found' };
  var hit = null;
  if (events && typeof resolveEventFromList_ === 'function') hit = resolveEventFromList_(events, key);
  else if (typeof resolveEventKey_ === 'function') hit = resolveEventKey_(key, events);
  else if (typeof resolveEventFromList_ === 'function') hit = resolveEventFromList_(events || [], key);
  if (!hit || !hit.event) return { ok: false, error: 'not_found' };

  var landing = null;
  try {
    if (landingLoader) landing = landingLoader(hit.event);
    else if (typeof landingDataCached_ === 'function') landing = landingDataCached_(hit.event, 'a');
    else if (typeof getLandingData_ === 'function') landing = getLandingData_(hit.event, 'a');
  } catch (e) { landing = null; }
  if (!landing) return { ok: false, error: 'not_found' };

  var preview = (params && params.preview) || '';
  if (!publicLandingVisible_(landing, preview)) {
    return { ok: false, error: 'draft' };
  }

  return {
    ok: true,
    canonicalSlug: hit.canonicalSlug,
    resolvedFromAlias: !!hit.resolvedFromAlias,
    event: sanitizePublicLanding_(landing)
  };
}

function readPostBody_(e) {
  var raw = (e && e.postData && e.postData.contents) || '';
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (err) { return {}; }
}

function isPublicRsvpRequest_(e, body) {
  var params = (e && e.parameter) || {};
  var b = body || {};
  var action = String(params.action || b.action || '').trim().toLowerCase();
  var api = String(params.api || b.api || '').trim().toLowerCase();
  return action === 'rsvp' || api === 'rsvp';
}

function publicRsvpFormData_(payload) {
  var p = payload || {};
  if (p.formData && typeof p.formData === 'object') return p.formData;
  if (p.answers || p.emailValue) {
    return {
      emailValue: p.emailValue || p.email || '',
      answers: p.answers || []
    };
  }
  var answers = [];
  var map = [
    ['First Name', p.firstName || p.first_name],
    ['Last Name', p.lastName || p.last_name],
    ['Name', p.name],
    ['Email', p.email],
    ['Title', p.title],
    ['Organization', p.organization || p.company],
    ['Company', p.company]
  ];
  map.forEach(function (pair) {
    if (pair[1]) answers.push({ label: pair[0], value: String(pair[1]) });
  });
  return {
    emailValue: p.email || p.emailValue || '',
    answers: answers
  };
}

function handlePublicRsvpPost_(e, body) {
  var params = (e && e.parameter) || {};
  var payload = {};
  Object.keys(params).forEach(function (k) { payload[k] = params[k]; });
  Object.keys(body || {}).forEach(function (k) { payload[k] = body[k]; });

  var key = String(payload.slug || payload.event || payload.eventId || '').trim();
  if (!key) return publicApiJson_({ ok: false, success: false, message: 'Event is required.', error: 'not_found' });

  var hit = (typeof resolveEventKey_ === 'function') ? resolveEventKey_(key) : null;
  if (!hit || !hit.event) {
    return publicApiJson_({ ok: false, success: false, message: 'Event not found.', error: 'not_found' });
  }

  var token = String(payload.token || payload.rsvpToken || hit.event.rsvpToken || '').trim();
  var formData = publicRsvpFormData_(payload);
  var eventId = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(hit.event) : key;
  var result;
  try {
    result = submitRSVP(eventId, token, formData);
  } catch (err) {
    return publicApiJson_({ ok: false, success: false, message: err.message || 'RSVP failed.' });
  }
  result = result || {};
  var ok = !!result.success;
  return publicApiJson_({
    ok: ok,
    success: ok,
    message: ok ? (result.duplicate ? 'Already requested.' : 'Request received.') : (result.error || 'RSVP failed.'),
    duplicate: !!result.duplicate,
    status: result.status || '',
    waitlisted: !!result.waitlisted,
    closed: !!result.closed,
    canonicalSlug: hit.canonicalSlug,
    resolvedFromAlias: !!hit.resolvedFromAlias,
    venue: result.venue || ''
  });
}

function routePublicPost_(e) {
  var body = readPostBody_(e);
  if (isPublicRsvpRequest_(e, body)) return handlePublicRsvpPost_(e, body);
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    publicApiSponsorFree_: publicApiSponsorFree_,
    publicApiWantsArchived_: publicApiWantsArchived_,
    publicApiWantsHidden_: publicApiWantsHidden_,
    publicEventsListCacheSuffix_: publicEventsListCacheSuffix_,
    publicEventListItem_: publicEventListItem_,
    landingIsPublished_: landingIsPublished_,
    publicEventsListCacheKey_: publicEventsListCacheKey_,
    publicEventsListCacheGet_: publicEventsListCacheGet_,
    publicEventsListCachePut_: publicEventsListCachePut_,
    eventContentDirectoryFields_: eventContentDirectoryFields_,
    eventContentDirectoryMapFromValues_: eventContentDirectoryMapFromValues_,
    lookupEventContentDirectory_: lookupEventContentDirectory_,
    loadEventContentDirectoryMap_: loadEventContentDirectoryMap_,
    publicEventDirectoryData_: publicEventDirectoryData_,
    resetPublicEventsListMemo_: function () { _publicEventsListMemo = null; },
    publicLandingVisible_: publicLandingVisible_,
    sanitizePublicLanding_: sanitizePublicLanding_,
    buildPublicEventsList_: buildPublicEventsList_,
    publicApiEventKeyFromParams_: publicApiEventKeyFromParams_,
    buildPublicEventDetail_: buildPublicEventDetail_,
    isPublicRsvpRequest_: isPublicRsvpRequest_,
    publicRsvpFormData_: publicRsvpFormData_,
    readPostBody_: readPostBody_
  };
}
