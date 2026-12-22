/**
 * PublicApi.gs · Read-only JSON for an external fast front-end.
 *
 * GET  ?api=events
 * GET  ?api=event&slug=<slug-or-key>   (also &event=, optional &preview=)
 * POST action=rsvp / api=rsvp / JSON { api: "rsvp", slug|event, ... }
 *
 * Event reads reuse landingDataCached_ / getLandingData_ and the same
 * Draft/Published + preview-token gate as doGetLanding_. RSVP writes
 * delegate to submitRSVP after the slug resolver finds the event.
 */

function publicApiJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function servePublicApiGet_(e) {
  var params = (e && e.parameter) || {};
  var api = String(params.api || '').trim().toLowerCase();
  try {
    if (api === 'events') return publicApiJson_(buildPublicEventsList_());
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
  return {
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
    heroImageUrl: data.venueImageUrl || ''
  };
}

function landingIsPublished_(landing) {
  var status = landing && landing.lpStatus;
  if (typeof landingPublishStatus_ === 'function') {
    return landingPublishStatus_({ _lpStatus: status }) !== 'draft';
  }
  return String(status || '').toLowerCase() !== 'draft';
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
  return out;
}

function buildPublicEventsList_(events, landingLoader) {
  var list = events;
  if (!list) {
    list = (typeof eventsLiteCached_ === 'function') ? eventsLiteCached_() : [];
  }
  var load = landingLoader || function (ev) {
    try {
      if (typeof landingDataCached_ === 'function') return landingDataCached_(ev, 'a');
      if (typeof getLandingData_ === 'function') return getLandingData_(ev, 'a');
    } catch (e) { return null; }
    return null;
  };
  var items = [];
  for (var i = 0; i < list.length; i++) {
    var ev = list[i];
    if (!ev || !ev.eventName) continue;
    var landing = null;
    try { landing = load(ev); } catch (e2) { landing = null; }
    if (!landing) continue;
    if (!landingIsPublished_(landing)) continue;
    items.push(publicEventListItem_(ev, landing));
  }
  items.sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    events: items
  };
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
    resolvedFromAlias: !!hit.resolvedFromAlias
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
    publicEventListItem_: publicEventListItem_,
    landingIsPublished_: landingIsPublished_,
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
