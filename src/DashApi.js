/**
 * DashApi.gs · CODE_VERSION 93 · A read-only API so Claude can look things up in
 * the Event Dash (Stan, 2026-12-16: "if we want to create a MCP or connection to
 * update event dash info directly from Claude" → start with read-only tools added
 * to the StormSpot connector).
 *
 * HOW IT IS CALLED. The StormSpot connector (Evin's app) sends a POST to the
 * public web app URL with a JSON body:
 *     { "key": "<EVENT_DASH_API_KEY>", "action": "list_events", "args": { ... } }
 * and gets back JSON: { ok: true, data: ... } or { ok: false, error: "..." }.
 * Apps Script answers a POST with a redirect to script.googleusercontent.com;
 * the caller follows it (fetch does this by default).
 *
 * THE KEY. Script Property EVENT_DASH_API_KEY. Run makeEventDashApiKey() once
 * from the editor: it makes a random key, saves it and shows it in the log so it
 * can be handed to Evin for the connector's settings. Run it again to replace
 * the key (the old one stops working at once). With no key saved, every call is
 * refused.
 *
 * WHAT IT CAN DO. Read only. Nothing here changes a sheet, sends an email or
 * posts to Slack. Guest email addresses are never returned (names, titles and
 * companies are, for staff use through Claude).
 *
 *   list_events     { include_past?: bool }          upcoming events with RSVP counts
 *   get_event       { event }                         one event: details, counts,
 *                                                     who's coming (titles), timeline,
 *                                                     landing page status, what's missing
 *   list_pending    { event? }                        RSVPs waiting for review (all
 *                                                     upcoming events, or one)
 *   get_guest_list  { event, status? }                everyone on an event's sheet,
 *                                                     optionally one status
 *   sponsor_slots   {}                                2027 tracker: slots, holds, flags
 *   needs_me        {}                                the Dash's "What needs me" list
 *   sponsor_updates { event }                         this week's sponsor updates
 *
 * `event` is the event's id (the slug in its links, e.g. "nyc-rangers-suite-night"),
 * its internal name, or its public title.
 */

var _DASH_API_OK = false;  // true only inside an API call whose key checked out

function doPost(e) {
  if (typeof routeAdminPost_ === 'function') {
    var adminOut = routeAdminPost_(e);
    if (adminOut) return adminOut;
  }
  if (typeof routePublicPost_ === 'function') {
    var publicOut = routePublicPost_(e);
    if (publicOut) return publicOut;
  }
  var out;
  try {
    var body = {};
    try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (pe) { return dashApiJson_({ ok: false, error: 'Body must be JSON.' }); }
    var saved = PropertiesService.getScriptProperties().getProperty('EVENT_DASH_API_KEY') || '';
    if (!saved || !body.key || String(body.key) !== saved) {
      Utilities.sleep(500);
      return dashApiJson_({ ok: false, error: 'Not allowed.' });
    }
    _DASH_API_OK = true;
    var action = String(body.action || '');
    var args = body.args || {};
    var fn = DASH_API_ACTIONS_[action];
    if (!fn) return dashApiJson_({ ok: false, error: 'Unknown action. Use one of: ' + Object.keys(DASH_API_ACTIONS_).join(', ') + '.' });
    out = { ok: true, data: fn(args) };
    Logger.log('DashApi ' + action + ' ok');
  } catch (err) {
    Logger.log('DashApi error: ' + err.message);
    out = { ok: false, error: err.message };
  } finally {
    _DASH_API_OK = false;
  }
  return dashApiJson_(out);
}

function dashApiJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor. Makes and saves the key, and shows it in the log. */
function makeEventDashApiKey() {
  var key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('EVENT_DASH_API_KEY', key);
  Logger.log('Event Dash API key saved. Give this to Evin for the StormSpot connector, and keep it out of Slack channels and docs:\n' + key);
  return 'saved';
}

var DASH_API_ACTIONS_ = {
  list_events: dashApiListEvents_,
  get_event: dashApiGetEvent_,
  list_pending: dashApiListPending_,
  get_guest_list: dashApiGuestList_,
  sponsor_slots: function () { return getSponsorSlots(false); },
  needs_me: function () { var r = getNeedsMe(); if (r) delete r.state; return r; },
  sponsor_updates: function (a) { var ev = dashApiFindEvent_(a.event); return getSponsorUpdatePanel(checkinSlug_(ev.eventName)); }
};

function dashApiToday_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }

/** Find an event by id (slug), internal name or public title. Throws a plain error if not found. */
function dashApiFindEvent_(q) {
  var s = String(q || '').trim().toLowerCase();
  if (!s) throw new Error('Say which event (its id, name or title).');
  var events = eventsLiteCached_();
  if (typeof resolveEventFromList_ === 'function') {
    var resolved = resolveEventFromList_(events, q);
    if (resolved && resolved.event) return resolved.event;
  }
  var norm = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  var hit = events.filter(function (ev) {
    return checkinSlug_(ev.eventName) === s || String(ev.eventName).toLowerCase() === s || String(ev.externalEventName || '').toLowerCase() === s;
  })[0];
  if (!hit) {
    var n = norm(s);
    var loose = events.filter(function (ev) { return norm(ev.eventName).indexOf(n) >= 0 || norm(ev.externalEventName).indexOf(n) >= 0; });
    if (loose.length === 1) hit = loose[0];
    else if (loose.length > 1) throw new Error('More than one event matches "' + q + '": ' + loose.map(function (ev) { return checkinSlug_(ev.eventName); }).join(', ') + '.');
  }
  if (!hit) throw new Error('No event matches "' + q + '".');
  return hit;
}

function dashApiEventBasics_(ev) {
  var slug = checkinSlug_(ev.eventName);
  var base = (CONFIG.WEB_APP_URL || '').split('?')[0];
  return {
    id: slug,
    name: ev.eventName,
    title: ev.externalEventName || ev.eventName,
    date: ev.eventDate,
    start: ev.startTime ? (typeof formatTimeForDisplay_ === 'function' ? formatTimeForDisplay_(ev.startTime) : String(ev.startTime)) : '',
    end: ev.endTime ? (typeof formatTimeForDisplay_ === 'function' ? formatTimeForDisplay_(ev.endTime) : String(ev.endTime)) : '',
    timezone: ev.timezone || '',
    type: ev.eventType || '',
    city: ev.city || '',
    venue: ev.venue || '',
    sponsors: (typeof splitSponsors_ === 'function') ? splitSponsors_(ev.sponsors) : String(ev.sponsors || '').split(/\s*,\s*/).filter(Boolean),
    host: ev.host || '',
    member_led: !!ev.isMemberOnly,
    target: Number(ev.targetAttendees) || 0,
    registration: ev.registrationStatus || '',
    on_website: !!ev.publishToWebsite,
    landing_page: base ? base + '?view=landing&event=' + slug : ''
  };
}

function dashApiCounts_(ev) {
  try {
    var sheet = ev.responseSheetUrl ? openResponseSheet_(ev) : null;
    if (!sheet) return null;
    var c = countRsvpsByStatus_(sheet);
    return { approved: c.attending, pending: c.pending, waitlisted: c.waitlisted };
  } catch (e) { return null; }
}

function dashApiListEvents_(a) {
  var today = dashApiToday_();
  var events = eventsLiteCached_().filter(function (ev) { return ev.eventDate && (a.include_past || ev.eventDate >= today); });
  events.sort(function (x, y) { return String(x.eventDate).localeCompare(String(y.eventDate)); });
  if (a.include_past) events = events.slice(-60);
  return events.map(function (ev) {
    var b = dashApiEventBasics_(ev);
    if (ev.eventDate >= today) b.rsvps = dashApiCounts_(ev);
    return b;
  });
}

function dashApiGetEvent_(a) {
  var ev = dashApiFindEvent_(a.event);
  var b = dashApiEventBasics_(ev);
  b.rsvps = dashApiCounts_(ev);
  try {
    var D = sponsorUpdateData_(ev);
    b.confirmed_brands = D.brands;
    b.whos_coming = { mix: D.mix, guests: D.guests };  // titles and companies, no names or emails
    b.timeline = D.steps.map(function (s) { return { date: s.date, step: s.label, detail: s.detail, done: s.done }; });
    b.next_up = D.nextNote || (D.next ? D.next.label + ' on ' + D.next.date : '');
  } catch (e) { b.timeline_error = e.message; }
  try {
    var L = getLandingEditorData_(ev, 'a');
    b.landing = {
      sponsor_logos: (L.sponsorLogoUrls || []).filter(Boolean).length,
      sponsor_websites: L.sponsorWebsiteUrls || [],
      venue_website: L.venueWebsiteUrl || '',
      has_venue_description: !!String(L.venueDescription || '').trim(),
      has_about_text: !!String(L.aboutEvent || '').trim(),
      has_host_photo: !!L.hostHeadshotUrl,
      moderator: L.moderatorName || ''
    };
    b.whats_missing = dashApiMissing_(L);
  } catch (e2) { b.landing_error = e2.message; }
  return b;
}

/** Same checks as the LP editor's "What's missing" list (LandingPageEditor.html, CV90). */
function dashApiMissing_(d) {
  var items = [];
  var add = function (level, text) { items.push({ level: level, text: text }); };
  var isVirtual = /virtual/i.test(d.venue || '') || /virtual/i.test(d.city || '');
  var names = d.isMemberOnly ? [] : String(d.sponsors || '').split(/\s*[,|]\s*|\s+&\s+/).filter(Boolean);
  var logos = (d.sponsorLogoUrls || []).filter(Boolean), sites = d.sponsorWebsiteUrls || [];
  if (!d.isMemberOnly && !names.length) add('High', 'No sponsors listed, so the sponsor section is hidden.');
  if (!isVirtual && !String(d.venue || '').trim()) add('High', 'No venue name.');
  if (!String(d.aboutEvent || '').trim()) add('High', 'No "About the event" text.');
  if (names.length) {
    var noLogo = 0, noSite = 0;
    for (var i = 0; i < names.length; i++) {
      if (!String((d.sponsorLogoUrls || [])[i] || '').trim()) noLogo++;
      if (!String(sites[i] || '').trim()) noSite++;
    }
    if (noLogo) add('Medium', noLogo + ' sponsor(s) with no logo.');
    if (logos.length > names.length) add('Medium', 'More logos than sponsors.');
    if (noSite) add('Low', noSite + ' sponsor(s) with no website link.');
  }
  if (!isVirtual) {
    if (!((d.venueImagesA || []).length || d.venueImageUrlA || d.venueImageUrl)) add('Medium', 'No venue photo.');
    if (!String(d.venueDescription || '').trim()) add('Low', 'No venue description.');
    if (!String(d.venueWebsiteUrl || '').trim()) add('Low', 'No venue website.');
  }
  if (String(d.host || '').trim() && !d.hostHeadshotUrl) add('Medium', 'No host photo.');
  if (String(d.moderatorName || '').trim() && !d.moderatorHeadshotUrl) add('Medium', 'No moderator photo.');
  if (d.settings && d.settings.publishToWebsite === false) add('Low', 'Not on the website events list.');
  return items;
}

/** Guest rows for staff use: no email addresses. */
function dashApiRows_(ev, statusFilter) {
  var q = getApprovalQueue(ev.row);
  if (!q || q.success === false) throw new Error((q && q.error) || 'Could not read the guest list.');
  var f = String(statusFilter || '').trim().toLowerCase();
  return (q.rows || []).filter(function (r) { return !f || String(r.status).toLowerCase() === f; }).map(function (r) {
    return { name: r.name, title: r.title, company: r.org, status: r.status, submitted: r.submittedAt, referred_by: r.referredBy || '', possible_duplicate: !!r.duplicateOf };
  });
}

function dashApiListPending_(a) {
  var events;
  if (a.event) events = [dashApiFindEvent_(a.event)];
  else {
    // Only open the sheets of events the (cached) approval summary says have someone pending.
    var sum = getApprovalQueueSummary() || {};
    var rows = {};
    (sum.events || []).forEach(function (s) { if (s.pending > 0) rows[s.eventRow] = true; });
    events = eventsLiteCached_().filter(function (ev) { return rows[ev.row]; });
  }
  var out = [];
  events.forEach(function (ev) {
    var rows;
    try { rows = dashApiRows_(ev, 'pending'); } catch (e) { return; }
    if (a.event || rows.length) out.push({ event: checkinSlug_(ev.eventName), title: ev.externalEventName || ev.eventName, date: ev.eventDate, pending: rows });
  });
  return out;
}

function dashApiGuestList_(a) {
  var ev = dashApiFindEvent_(a.event);
  var f = String(a.status || '').trim().toLowerCase();
  var guests = [];
  // Approved guests (the approval queue only holds pending and waitlisted rows).
  if (!f || f === 'approved') {
    nameTagGuests_(ev).forEach(function (g) {
      guests.push({ name: (g.first + ' ' + g.last).trim() || g.tag, title: g.title, company: g.company, status: 'Approved' });
    });
  }
  if (f !== 'approved') guests = guests.concat(dashApiRows_(ev, f));
  return { event: checkinSlug_(ev.eventName), title: ev.externalEventName || ev.eventName, date: ev.eventDate, guests: guests };
}

/** Run from the editor to check every action works (read-only; logs sizes and errors, not guest details). */
function dashApiSelfTest() {
  var lines = [];
  _DASH_API_OK = true;
  try {
    var evs = DASH_API_ACTIONS_.list_events({});
    lines.push('list_events: ' + evs.length + ' upcoming');
    var first = evs[0] && evs[0].id;
    ['get_event', 'list_pending', 'get_guest_list', 'sponsor_slots', 'needs_me', 'sponsor_updates'].forEach(function (a) {
      var t = Date.now();
      try {
        var r = DASH_API_ACTIONS_[a]({ event: (a === 'list_pending' ? undefined : first) });
        lines.push(a + ': ok, ' + JSON.stringify(r).length + ' bytes, ' + (Date.now() - t) + ' ms' + (JSON.stringify(r).indexOf('@') >= 0 && a !== 'sponsor_slots' ? ' (contains @: check)' : ''));
      } catch (e) { lines.push(a + ': ERROR ' + e.message); }
    });
  } finally { _DASH_API_OK = false; }
  Logger.log(lines.join('\n'));
  return lines.join('\n');
}
