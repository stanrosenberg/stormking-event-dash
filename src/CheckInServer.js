/**
 * CheckIn.gs · CODE_VERSION 75 · Door check-in (Stan, 2026-10-23).
 *
 * CV75: list sorts A–Z by first name on the page (toggle for last name /
 * company). "Nudge" for anyone not here yet: an email from Storm King
 * (sendStormKingEmail_, one per guest per event, logged in "Nudged At"), or a
 * text from the door person's own phone when the RSVP form collected a phone
 * number. "Nudge everyone not here" emails the rest in one go. Guests who
 * declined the Google Calendar invite are tagged (calendarResponses_), and are
 * skipped by the bulk nudge.
 *
 *
 * A phone-first page for whoever is at the door: the approved guest list,
 * search, one tap to check someone in (or undo), live counts, and walk-ins.
 *
 * URL: ?view=checkin&event={slug}&k={key}   (served by doGet → doGetCheckin_)
 *
 * Access is by a per-event key, not sign-in, so a host, a sponsor or venue
 * staff can run the door without a Storm King account. The key lives in Script
 * Properties as CHECKIN_KEY_{slug}; staff create/copy it from the Dashboard
 * (getCheckinLink) and can reset it (resetCheckinLink), which kills old links.
 * The page shows names, titles and companies only, never emails.
 *
 * Writes to the event's response sheet:
 *   "Checked In At"  timestamp, or blank after an undo (created on first use).
 *   Walk-ins: a new row, RSVP Status Approved, Reviewed By "walk-in (door)",
 *   and Finalized At stamped so the 10-minute approval sweep never sends them a
 *   confirmation email or calendar add after the fact.
 */

var CHECKIN_COL = 'Checked In At';
var NUDGED_COL = 'Nudged At';
var CHECKIN_PROP_PREFIX = 'CHECKIN_KEY_';

function checkinSlug_(eventName) {
  return String(eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
}

function checkinKeyFor_(slug) {
  return PropertiesService.getScriptProperties().getProperty(CHECKIN_PROP_PREFIX + slug) || '';
}

function validCheckinKey_(slug, key) {
  var real = checkinKeyFor_(slug);
  return !!real && !!key && String(key) === real;
}

function checkinEventByRow_(eventRow) {
  var events = getEventsFromConfig_lite_();
  for (var i = 0; i < events.length; i++) if (events[i].row === eventRow) return events[i];
  return null;
}

/** Staff: return the door link for an event, creating its key the first time. */
function getCheckinLink(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);
  var key = checkinKeyFor_(slug);
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '').substring(0, 20);
    PropertiesService.getScriptProperties().setProperty(CHECKIN_PROP_PREFIX + slug, key);
  }
  return { success: true, url: getWebAppUrl().split('?')[0] + '?view=checkin&event=' + slug + '&k=' + key };
}

/** Staff: issue a new key. Every previously shared door link stops working. */
function resetCheckinLink(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  PropertiesService.getScriptProperties().deleteProperty(CHECKIN_PROP_PREFIX + checkinSlug_(ev.eventName));
  return getCheckinLink(eventRow);
}

function doGetCheckin_(e, eventId) {
  var key = (e && e.parameter && e.parameter.k) || '';
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (!ev || !validCheckinKey_(eventId, key)) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:72px 20px;color:#17453F">' +
      '<h1 style="font-family:Georgia,serif;font-weight:600">Check-in link not valid</h1>' +
      '<p style="color:#5E6B69">Ask the Storm King team for the current door link.</p></div>');
  }
  var tpl = HtmlService.createTemplateFromFile('CheckIn');
  tpl.injectedEventId = eventId;
  tpl.injectedKey = key;
  return tpl.evaluate()
    .setTitle('Check-in · ' + (ev.externalEventName || ev.eventName))
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Column indexes on a response sheet, by header (new, hybrid and legacy layouts). */
function checkinCols_(headers) {
  var h = headers.map(function (x) { return String(x || '').trim().toLowerCase(); });
  var find = function (names) { for (var i = 0; i < names.length; i++) { var j = h.indexOf(names[i]); if (j !== -1) return j; } return -1; };
  var contains = function (part, avoid) { for (var i = 0; i < h.length; i++) if (h[i].indexOf(part) !== -1 && (!avoid || h[i].indexOf(avoid) === -1)) return i; return -1; };
  var c = {
    first: find(['first name']), last: find(['last name']), name: find(['name', 'full name', 'your name']),
    title: find(['title', 'job title', 'role']), org: find(['organization', 'company', 'org', 'brand', 'company name']),
    email: find(['email', 'work email']), checked: find([CHECKIN_COL.toLowerCase()]),
    nudged: find([NUDGED_COL.toLowerCase()]),
    phone: find(['phone', 'phone number', 'mobile', 'mobile number', 'cell', 'cell phone'])
  };
  if (c.phone < 0) c.phone = contains('phone');
  if (c.email < 0) c.email = contains('email');
  if (c.org < 0) c.org = contains('company', 'size');
  if (c.title < 0) c.title = contains('title');
  return c;
}

/** Page data: the event header plus everyone in the room (approved / blank status). */
function getCheckinList(eventId, key, sinceHash) {
  if (!validCheckinKey_(eventId, key)) return { success: false, error: 'This check-in link is no longer valid.' };
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { success: false, error: 'No guest list for this event yet.' };

  var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
  var data = sheet.getDataRange().getValues();
  var guests = [];
  var responses = null;
  try { responses = calendarResponses_(ev); } catch (calErr) { responses = null; }
  var dupRows = {};
  try { dupRows = findRsvpDuplicates_(data).byRow; } catch (dupErr) { dupRows = {}; }  // CV75
  // CV78 (Grace's idea, Kristen call 10/23): Face Book photos on the door list.
  // Only a yes/no goes to the page; the photo itself comes from getCheckinPhotos.
  var enrich = {};
  try { enrich = getEnrichmentData_(ev.eventName) || {}; } catch (enErr) { enrich = {}; }
  if (data.length > 1) {
    var c = checkinCols_(data[0]);
    var statusIdx = statusColIndexFromHeaders_(data[0]);
    var seen = {};
    for (var i = data.length - 1; i >= 1; i--) { // newest first so a re-submission wins
      var r = data[i];
      if (!rowIsAttending_(r, statusIdx)) continue;
      var name = c.first >= 0
        ? (String(r[c.first] || '') + ' ' + String(c.last >= 0 ? r[c.last] || '' : '')).trim()
        : String(c.name >= 0 ? r[c.name] || '' : '').trim();
      if (!name) continue;
      var email = c.email >= 0 ? String(r[c.email] || '').trim().toLowerCase() : '';
      var dedupe = email || name.toLowerCase();
      if (seen[dedupe]) continue;
      seen[dedupe] = true;
      var checked = c.checked >= 0 ? r[c.checked] : '';
      var nudged = c.nudged >= 0 ? r[c.nudged] : '';
      var calResp = (responses && email) ? (responses[email] || '') : '';
      guests.push({
        row: i + 1,
        name: name,
        last: c.last >= 0 && c.first >= 0 ? String(r[c.last] || '').trim() : name.split(' ').slice(-1)[0],
        title: c.title >= 0 ? String(r[c.title] || '').trim() : '',
        company: c.org >= 0 ? String(r[c.org] || '').trim() : '',
        checkedInAt: checked ? Utilities.formatDate(new Date(checked), Session.getScriptTimeZone(), 'h:mm a') : '',
        checkedIn24: checked ? Utilities.formatDate(new Date(checked), Session.getScriptTimeZone(), 'HH:mm') : '',  // for editing the time
        // CV75 (no contact details sent; phone/email are looked up server-side on nudge)
        nudgedAt: nudged ? (nudged instanceof Date ? Utilities.formatDate(nudged, Session.getScriptTimeZone(), 'h:mm a') : String(nudged)) : '',
        canEmail: email.indexOf('@') > 0,
        canText: c.phone >= 0 && String(r[c.phone] || '').replace(/[^0-9+]/g, '').length >= 7,
        declined: calResp === 'declined',
        hasPhoto: !!(enrich[name.toLowerCase()] && enrich[name.toLowerCase()].photoFileId),
        // CV75: name of the other RSVP this one probably duplicates (no email/phone).
        // Only when the other row is also on the door list and isn't simply the same email.
        possibleDuplicateOf: (function (d) {
          if (!d || d.reason === 'same email' || !data[d.row - 1] || !rowIsAttending_(data[d.row - 1], statusIdx)) return '';
          return d.name || 'another RSVP';
        })(dupRows[i + 1])
      });
    }
  }
  // CV94: multi-day events: today's guests and today's check-in (MultiDay.gs).
  try { if (typeof mdCheckinFilter_ === 'function') guests = mdCheckinFilter_(ev, data, guests); } catch (mdErr) { Logger.log('mdCheckinFilter_: ' + mdErr.message); }
  // CV75: A–Z by first name by default (the page can re-sort).
  guests.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0; });
  // CV78 speed: the door page refreshes every 20 seconds. When nothing changed it
  // gets a tiny "unchanged" answer instead of the whole list again.
  var hash = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(guests))).substring(0, 16);
  if (sinceHash && sinceHash === hash) return { success: true, unchanged: true, hash: hash };
  return {
    success: true,
    hash: hash,
    event: {
      title: (ev.externalEventName || ev.eventName) + ((typeof mdTodayLabel_ === 'function' && mdTodayLabel_(ev)) ? ' \u00B7 ' + mdTodayLabel_(ev) : ''),
      startTime: ev.startTime ? formatTimeForDisplay_(ev.startTime) : '',
      date: ev.eventDate || '',
      venue: ev.venue || '',
      city: ev.city || ''
    },
    guests: guests,
    serverTime: new Date().toISOString()
  };
}

/**
 * CV78: Face Book photos for the door list, a few guests at a time.
 * Takes sheet rows (not Drive file IDs) so the page never learns file IDs, and
 * only returns photos for guests who are on the approved list.
 * @returns {Object} { success, photos: { row: dataUrl } }
 */
function getCheckinPhotos(eventId, key, rows) {
  if (!validCheckinKey_(eventId, key)) return { success: false, error: 'This check-in link is no longer valid.' };
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { success: false, photos: {} };
  var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
  var data = sheet.getDataRange().getValues();
  var c = checkinCols_(data[0] || []);
  var statusIdx = statusColIndexFromHeaders_(data[0] || []);
  var enrich = getEnrichmentData_(ev.eventName) || {};
  var want = {}, ids = [];
  (rows || []).slice(0, 12).forEach(function (rw) {
    var n = parseInt(rw, 10);
    if (!(n > 1) || n > data.length) return;
    var r = data[n - 1];
    if (!rowIsAttending_(r, statusIdx)) return;
    var name = c.first >= 0
      ? (String(r[c.first] || '') + ' ' + String(c.last >= 0 ? r[c.last] || '' : '')).trim()
      : String(c.name >= 0 ? r[c.name] || '' : '').trim();
    var en = enrich[name.toLowerCase()];
    if (en && en.photoFileId) { want[n] = en.photoFileId; if (ids.indexOf(en.photoFileId) === -1) ids.push(en.photoFileId); }
  });
  var got = ids.length ? (getPhotoBatch(ids) || {}) : {};
  var photos = {};
  Object.keys(want).forEach(function (n) { if (got[want[n]]) photos[n] = got[want[n]]; });
  return { success: true, photos: photos };
}

/** Check a guest in (checked=true) or undo it (checked=false). */
function setCheckIn(eventId, key, sheetRow, checked) {
  if (!validCheckinKey_(eventId, key)) return { success: false, error: 'This check-in link is no longer valid.' };
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { success: false, error: 'Event not found.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (e) { return { success: false, error: 'Busy, tap again.' }; }
  try {
    var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
    var rowNum = parseInt(sheetRow, 10);
    if (!(rowNum > 1) || rowNum > sheet.getLastRow()) return { success: false, error: 'Guest not found.' };
    // Only someone on the approved list can be checked in from this page.
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var rowVals = sheet.getRange(rowNum, 1, 1, headers.length).getValues()[0];
    if (!rowIsAttending_(rowVals, statusColIndexFromHeaders_(headers))) return { success: false, error: 'That guest isn\'t on the approved list.' };
    var col = findOrCreateResponseCol_(sheet, CHECKIN_COL);
    var stamp = checked ? new Date() : '';
    sheet.getRange(rowNum, col).setValue(stamp);
    try { if (typeof mdCheckinWrite_ === 'function') mdCheckinWrite_(ev, sheet, rowNum, stamp, col); } catch (mdErr) { Logger.log('mdCheckinWrite_: ' + mdErr.message); }  // CV94
    return { success: true, checkedInAt: checked ? Utilities.formatDate(stamp, Session.getScriptTimeZone(), 'h:mm a') : '' };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Door page (Stan, 11/6): correct a check-in time, e.g. someone checked in late
 * on the list or ticked by mistake earlier. hhmm is "HH:mm" (24-hour) on the
 * event's date, in the script's timezone like every other stamp. Only for
 * guests already checked in.
 */
function setCheckInTime(eventId, key, sheetRow, hhmm) {
  if (!validCheckinKey_(eventId, key)) return { success: false, error: 'This check-in link is no longer valid.' };
  var m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m || +m[1] > 23 || +m[2] > 59) return { success: false, error: 'Pick a time.' };
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { success: false, error: 'Event not found.' };
  var tz = Session.getScriptTimeZone();
  var day = String(ev.eventDate || '').substring(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) day = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var mdT = null;  // CV94: on a multi-day event the time is for today's day
  try { mdT = (typeof mdToday_ === 'function') ? mdToday_(ev) : null; } catch (mdErr) {}
  if (mdT) day = mdT.date;
  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
    var rowNum = parseInt(sheetRow, 10);
    if (!(rowNum > 1) || rowNum > sheet.getLastRow()) return { success: false, error: 'Guest not found.' };
    var col = findResponseCol_(sheet, CHECKIN_COL);
    if (col < 1 || !sheet.getRange(rowNum, col).getValue()) return { success: false, error: 'Check them in first, then change the time.' };
    var stamp = Utilities.parseDate(day + ' ' + (m[1].length === 1 ? '0' : '') + m[1] + ':' + m[2], tz, 'yyyy-MM-dd HH:mm');
    sheet.getRange(rowNum, col).setValue(stamp);
    if (mdT) { try { mdCheckinWrite_(ev, sheet, rowNum, stamp, col); } catch (mdErr2) {} }
    return { success: true, checkedInAt: Utilities.formatDate(stamp, tz, 'h:mm a'), checkedIn24: Utilities.formatDate(stamp, tz, 'HH:mm') };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Add someone who wasn't on the list and check them in. No guest email and no
 * calendar add: Finalized At is stamped so the approval sweep leaves them alone.
 */
function addWalkIn(eventId, key, guest) {
  if (!validCheckinKey_(eventId, key)) return { success: false, error: 'This check-in link is no longer valid.' };
  guest = guest || {};
  var first = String(guest.firstName || '').trim(), last = String(guest.lastName || '').trim();
  if (!first) return { success: false, error: 'Add at least a first name.' };
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { success: false, error: 'Event not found.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
    var answers = [
      { label: 'First Name', value: first },
      { label: 'Last Name', value: last },
      { label: 'Email', value: String(guest.email || '').trim() },
      { label: 'Title', value: String(guest.title || '').trim() },
      { label: 'Organization', value: String(guest.company || '').trim() }
    ];
    var built = buildResponseRowByHeader_(sheet, answers);
    if (built.newHeaders.length) {
      sheet.getRange(1, built.firstNewCol, 1, built.newHeaders.length).setValues([built.newHeaders]).setFontWeight('bold');
    }
    sheet.appendRow(built.row);
    var rowNum = sheet.getLastRow();
    var now = new Date();
    var f = {};
    f[RSVP_COLS.STATUS] = RSVP_STATUS.APPROVED;
    f[RSVP_COLS.REVIEWED_AT] = now;
    f[RSVP_COLS.REVIEWED_BY] = 'walk-in (door)';
    f[RSVP_COLS.FINALIZED_AT] = now;   // keeps the approval sweep from emailing them
    f[CHECKIN_COL] = now;
    setResponseFields_(sheet, rowNum, f);
    try { refreshDashboardCache(); } catch (e2) {}
    return { success: true, row: rowNum };
  } finally {
    lock.releaseLock();
  }
}


// ─────────────────────────── CV75: calendar responses ───────────────────────────

/**
 * email (lowercase) → 'accepted' | 'declined' | 'tentative' | 'needsAction',
 * read from the event's Google Calendar entry (Config Col I). Cached 5 min.
 */
function calendarResponses_(ev) {
  if (!ev || !ev.calendarEventId) return {};
  var key = 'calResp_' + String(ev.calendarEventId).replace(/[^a-zA-Z0-9]/g, '').substring(0, 60);
  var cache = CacheService.getScriptCache();
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var out = {};
  var item = Calendar.Events.get(calendarIdForEvent_(ev.calendarEventId), String(ev.calendarEventId).replace(/@google\.com$/, ''));  // CV78
  (item.attendees || []).forEach(function (a) {
    if (a.email) out[String(a.email).toLowerCase()] = a.responseStatus || 'needsAction';
  });
  try { cache.put(key, JSON.stringify(out), 300); } catch (e) {}
  return out;
}

/** Staff (Dash): who declined the calendar invite, matched to RSVP names. */
function getCalendarDeclines(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  if (!ev.calendarEventId) return { success: true, declined: [], note: 'No calendar invite on this event yet.' };
  var key = 'calResp_' + String(ev.calendarEventId).replace(/[^a-zA-Z0-9]/g, '').substring(0, 60);
  try { CacheService.getScriptCache().remove(key); } catch (e) {}
  var resp = calendarResponses_(ev);
  var names = {};
  if (ev.responseSheetUrl) {
    var data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues();
    var c = checkinCols_(data[0]);
    for (var i = 1; i < data.length; i++) {
      var em = c.email >= 0 ? String(data[i][c.email] || '').trim().toLowerCase() : '';
      if (!em) continue;
      var nm = c.first >= 0 ? (String(data[i][c.first] || '') + ' ' + String(c.last >= 0 ? data[i][c.last] || '' : '')).trim()
                            : String(c.name >= 0 ? data[i][c.name] || '' : '').trim();
      names[em] = { name: nm || em, company: c.org >= 0 ? String(data[i][c.org] || '').trim() : '' };
    }
  }
  var counts = { accepted: 0, declined: 0, tentative: 0, needsAction: 0 };
  var declined = [];
  Object.keys(resp).forEach(function (em) {
    var st = resp[em];
    if (counts[st] !== undefined) counts[st]++;
    if (st === 'declined') declined.push(names[em] || { name: em, company: '' });
  });
  return { success: true, declined: declined, counts: counts };
}

// ─────────────────────────────── CV75: nudges ───────────────────────────────

function nudgeContext_(eventId, key, sheetRow) {
  if (!validCheckinKey_(eventId, key)) return { error: 'This check-in link is no longer valid.' };
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { error: 'Event not found.' };
  var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var c = checkinCols_(headers);
  var rowNum = parseInt(sheetRow, 10);
  if (!(rowNum > 1) || rowNum > sheet.getLastRow()) return { error: 'Guest not found.' };
  var r = sheet.getRange(rowNum, 1, 1, headers.length).getValues()[0];
  if (!rowIsAttending_(r, statusColIndexFromHeaders_(headers))) return { error: 'That guest isn\'t on the approved list.' };
  var first = c.first >= 0 ? String(r[c.first] || '').trim() : String(c.name >= 0 ? r[c.name] || '' : '').trim().split(' ')[0];
  return {
    ev: ev, sheet: sheet, rowNum: rowNum, first: first,
    email: c.email >= 0 ? String(r[c.email] || '').trim() : '',
    phone: c.phone >= 0 ? String(r[c.phone] || '').trim() : '',
    checkedIn: c.checked >= 0 && !!r[c.checked],
    nudged: c.nudged >= 0 && !!r[c.nudged]
  };
}

function nudgeText_(ev, first) {
  var place = [ev.venue && String(ev.venue).toLowerCase() !== 'virtual' ? ev.venue : '', ev.city].filter(function (x) { return x; }).join(', ');
  return 'Hi ' + (first || 'there') + ', we\'re getting started' + (place ? ' at ' + place : '') +
    ' for ' + (ev.externalEventName || ev.eventName) + ' and wanted to check you\'re still on your way. ' +
    'If your plans changed, no problem at all, just reply and let us know.';
}

/**
 * Nudge one guest who hasn't arrived.
 *   channel 'email': Storm King sends it (once per guest per event).
 *   channel 'text':  returns the number + message so the door phone opens its
 *                    own Messages app (we can't send texts from Apps Script).
 */
function nudgeGuest(eventId, key, sheetRow, channel) {
  var ctx = nudgeContext_(eventId, key, sheetRow);
  if (ctx.error) return { success: false, error: ctx.error };
  if (ctx.checkedIn) return { success: false, error: 'Already checked in.' };
  var msg = nudgeText_(ctx.ev, ctx.first);
  var stamp = new Date();
  if (channel === 'text') {
    var digits = ctx.phone.replace(/[^0-9+]/g, '');
    if (digits.length < 7) return { success: false, error: 'No phone number on their RSVP.' };
    setResponseFields_(ctx.sheet, ctx.rowNum, (function () { var f = {}; f[NUDGED_COL] = 'text ' + Utilities.formatDate(stamp, Session.getScriptTimeZone(), 'h:mm a'); return f; })());
    return { success: true, phone: digits, message: msg, nudgedAt: 'text ' + Utilities.formatDate(stamp, Session.getScriptTimeZone(), 'h:mm a') };
  }
  if (ctx.nudged) return { success: false, error: 'Already nudged once.' };
  if (!isValidEmail_(ctx.email)) return { success: false, error: 'No email on their RSVP.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    sendStormKingEmail_(ctx.email, 'Are you on your way? ' + (ctx.ev.externalEventName || ctx.ev.eventName), msg + '\n\nSee you soon,\nThe Storm King team');
    var f = {}; f[NUDGED_COL] = stamp;
    setResponseFields_(ctx.sheet, ctx.rowNum, f);
  } finally { lock.releaseLock(); }
  return { success: true, nudgedAt: Utilities.formatDate(stamp, Session.getScriptTimeZone(), 'h:mm a') };
}

/** Email everyone approved who isn't here, hasn't been nudged, and didn't decline. */
function nudgeAllNotHere(eventId, key) {
  var list = getCheckinList(eventId, key);
  if (!list.success) return list;
  var targets = list.guests.filter(function (g) { return !g.checkedInAt && !g.nudgedAt && !g.declined && g.canEmail; }).slice(0, 60);
  var sent = 0, failed = 0;
  targets.forEach(function (g) {
    try { var r = nudgeGuest(eventId, key, g.row, 'email'); if (r.success) sent++; else failed++; } catch (e) { failed++; }
  });
  return { success: true, sent: sent, failed: failed };
}
