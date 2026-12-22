/**
 * Attendance.gs · CODE_VERSION 76 · No-shows, waitlist fill, "can't make it" (Stan, 2026-10-23).
 *
 * 1. NO-SHOW HISTORY. Door check-in (CV74) records who actually came. This
 *    rolls that up across every past event where check-in was used into an
 *    "Attendance History" tab on the Config spreadsheet (one row per email:
 *    approved, attended, no-shows, last no-show). The Approval Queue shows it
 *    on each request ("No-show at 2 of 3 events" / "Attended 3 events"), so a
 *    reviewer can waitlist a repeat no-show for a premium dinner. Nothing is
 *    decided automatically. Events from before check-in, or where nobody was
 *    checked in, are skipped so they can't count everyone as a no-show.
 *    Rebuilt nightly (installAttendanceHistoryTrigger, run once) and from the
 *    Dash's queue on demand.
 *
 * 2. "CAN'T MAKE IT?" LINK for the hand-sent day-before reminder. Reminders go
 *    out by hand as one email to many guests, so they can't carry each guest's
 *    personal release link. This gives one link per event
 *    (?view=release&event={slug}): the guest types their email and, if they're
 *    on the approved list, gets their own release link by email (the existing
 *    ?view=cancel page). The page never says whether an address is on the
 *    list, and each address can ask at most 3 times a day.
 *
 * (Filling a freed seat from the waitlist is in ApprovalQueue.html: one tap
 * approves the longest-waiting guest. Still a human decision, as before.)
 */

var ATTENDANCE_SHEET_ = 'Attendance History';
var ATTENDANCE_CACHE_KEY_ = 'attendanceHistory_v1';

/** Rebuild the history tab. Safe to run from the editor, a trigger, or the Dash. */
function rebuildAttendanceHistory() {
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var events = getEventsFromConfig_lite_().filter(function (ev) {
    return ev.responseSheetUrl && ev.eventDate && String(ev.eventDate).substring(0, 10) < today;
  });
  var people = {};
  var tracked = 0;

  events.forEach(function (ev) {
    var data;
    try { data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues(); }
    catch (e) { Logger.log('rebuildAttendanceHistory: ' + ev.eventName + ': ' + e.message); return; }
    if (data.length < 2) return;
    var c = checkinCols_(data[0]);
    if (c.checked < 0 || c.email < 0) return;
    var statusIdx = statusColIndexFromHeaders_(data[0]);

    var latest = {};
    for (var i = 1; i < data.length; i++) {
      var em = String(data[i][c.email] || '').trim().toLowerCase();
      if (em.indexOf('@') > 0) latest[em] = data[i];
    }
    var rows = Object.keys(latest).map(function (em) { return { em: em, r: latest[em] }; })
      .filter(function (x) { return rowIsAttending_(x.r, statusIdx); });
    if (!rows.some(function (x) { return !!x.r[c.checked]; })) return; // check-in not used here
    tracked++;
    var label = (ev.externalEventName || ev.eventName) + ' (' + String(ev.eventDate).substring(0, 10) + ')';

    rows.forEach(function (x) {
      var p = people[x.em] || (people[x.em] = { name: '', company: '', approved: 0, attended: 0, noShows: 0, lastNoShow: '' });
      var name = c.first >= 0 ? (String(x.r[c.first] || '') + ' ' + String(c.last >= 0 ? x.r[c.last] || '' : '')).trim()
                              : String(c.name >= 0 ? x.r[c.name] || '' : '').trim();
      if (name) p.name = name;
      if (c.org >= 0 && x.r[c.org]) p.company = String(x.r[c.org]).trim();
      p.approved++;
      if (x.r[c.checked]) p.attended++;
      else { p.noShows++; p.lastNoShow = label; }
    });
  });

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(ATTENDANCE_SHEET_) || ss.insertSheet(ATTENDANCE_SHEET_);
  sh.clearContents();
  var out = [['Email', 'Name', 'Company', 'Approved (tracked events)', 'Attended', 'No-shows', 'Last no-show', 'Updated']];
  var stamp = new Date();
  Object.keys(people).sort(function (a, b) { return people[b].noShows - people[a].noShows || a.localeCompare(b); })
    .forEach(function (em) { var p = people[em]; out.push([em, p.name, p.company, p.approved, p.attended, p.noShows, p.lastNoShow, stamp]); });
  sh.getRange(1, 1, out.length, out[0].length).setValues(out);
  sh.getRange(1, 1, 1, out[0].length).setFontWeight('bold');
  sh.setFrozenRows(1);
  try { CacheService.getScriptCache().remove(ATTENDANCE_CACHE_KEY_); } catch (e) {}

  var msg = 'Attendance history: ' + (out.length - 1) + ' people from ' + tracked + ' events with door check-in.';
  Logger.log(msg);
  return { success: true, people: out.length - 1, events: tracked };  // counts only, no guest data
}

/** Run once from the editor: rebuild the history every night around 3am. */
function installAttendanceHistoryTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'rebuildAttendanceHistory') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('rebuildAttendanceHistory').timeBased().everyDays(1).atHour(3).create();
  return 'Nightly attendance history trigger installed.';
}

/** email -> {a: approved, s: attended, n: no-shows}. Cached 6 hours. */
function attendanceHistoryMap_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(ATTENDANCE_CACHE_KEY_);
  if (hit) return JSON.parse(hit);
  var map = {};
  var sh = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName(ATTENDANCE_SHEET_);
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().forEach(function (r) {
      var em = String(r[0] || '').trim().toLowerCase();
      if (em) map[em] = { a: Number(r[3]) || 0, s: Number(r[4]) || 0, n: Number(r[5]) || 0 };
    });
  }
  try { cache.put(ATTENDANCE_CACHE_KEY_, JSON.stringify(map), 21600); } catch (e) { /* >100KB: read the sheet each time */ }
  return map;
}

/** Staff (queue): rebuild now, then the queue reloads. */
function refreshAttendanceHistory() {
  requireStaff_();
  return rebuildAttendanceHistory();
}

// ─────────────────────────── "Can't make it?" link ───────────────────────────

/** Staff: the one link to paste into a hand-sent reminder. */
function getReleaseLink(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  return { success: true, url: getWebAppUrl().split('?')[0] + '?view=release&event=' + checkinSlug_(ev.eventName) };
}

/** ?view=release: guest types their email to get their own release link. */
function renderReleaseRequestPage_(e, eventId) {
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  var esc = function (s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var title = ev ? esc(ev.externalEventName || ev.eventName) : '';
  var when = ev && ev.eventDate ? esc(ev.eventDate) + (ev.venue && String(ev.venue).toLowerCase() !== 'virtual' ? ' · ' + esc(ev.venue) : '') : '';
  var body = !ev
    ? '<h1>Event not found</h1><p>Email <a href="mailto:' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '">' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '</a> and we\'ll sort it out.</p>'
    : '<div class="eyebrow">Can\'t make it?</div><h1>' + title + '</h1>' + (when ? '<p class="when">' + when + '</p>' : '') +
      '<p>No problem, and thanks for letting us know. Enter the email you RSVP\'d with and we\'ll send you a link to release your seat, so someone on the waitlist can take it.</p>' +
      '<form id="f"><label for="em">Your email</label><input id="em" type="email" inputmode="email" autocomplete="email" autocapitalize="off" required>' +
      '<button id="b" type="submit">Email me the link</button></form><p id="m" class="msg" role="status"></p>' +
      '<script>document.getElementById("f").onsubmit=function(ev){ev.preventDefault();var b=document.getElementById("b"),m=document.getElementById("m"),v=document.getElementById("em").value.trim();' +
      'if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(v)){m.textContent="Check the email address.";return;}b.disabled=true;b.textContent="Sending…";' +
      'google.script.run.withSuccessHandler(function(r){b.textContent="Email me the link";b.disabled=false;m.textContent=(r&&r.message)||"Done.";})' +
      '.withFailureHandler(function(){b.disabled=false;b.textContent="Email me the link";m.textContent="Something went wrong. Please reply to your invite email instead.";})' +
      '.requestSeatRelease(' + JSON.stringify(eventId) + ',v);};</script>';
  return HtmlService.createHtmlOutput(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Storm King Consulting</title><meta name="robots" content="noindex">' +
    '<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,600&family=Inter:wght@400;600;800&display=swap" rel="stylesheet">' +
    '<style>body{margin:0;background:#F3F4EE;font-family:Inter,Helvetica,Arial,sans-serif;color:#3B4746}' +
    '.top{background:#17453F;border-top:4px solid #9CA77E;height:14px}.box{max-width:520px;margin:0 auto;padding:32px 16px}' +
    '.card{background:#fff;border:1px solid #DCE2D3;border-radius:16px;padding:28px 22px}' +
    '.eyebrow{font-size:12px;font-weight:800;letter-spacing:2.4px;text-transform:uppercase;color:#5F6C40}' +
    'h1{font-family:Newsreader,Georgia,serif;font-weight:600;font-size:28px;line-height:1.15;color:#17453F;margin:8px 0 6px}' +
    '.when{color:#5E6B69;font-size:14px;margin:0 0 16px}p{font-size:16px;line-height:1.55}' +
    'label{display:block;font-weight:700;font-size:14px;color:#17453F;margin:18px 0 6px}' +
    'input{width:100%;box-sizing:border-box;min-height:50px;padding:12px 14px;border:1.5px solid #DCE2D3;border-radius:12px;font-size:16px;font-family:inherit}' +
    'input:focus{outline:none;border-color:#225C53}button{width:100%;min-height:52px;margin-top:14px;border:none;border-radius:30px;background:#225C53;color:#fff;font-size:16px;font-weight:800;font-family:inherit;cursor:pointer}' +
    'button[disabled]{opacity:.6}.msg{font-size:15px;color:#225C53;min-height:22px}a{color:#225C53}</style></head>' +
    '<body><div class="top"></div><div class="box"><div class="card">' + body + '</div></div></body></html>'
  ).setTitle(ev ? 'Can\'t make it? · ' + (ev.externalEventName || ev.eventName) : 'Storm King Consulting')
   .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Public (called from the page above). Always answers the same way so the page
 * can't be used to find out who is on a guest list. Max 3 requests per email
 * per event per day.
 */
function requestSeatRelease(eventId, email) {
  var same = { success: true, message: 'If that email is on the guest list, a link to release your seat is on its way. Check your inbox in a minute or two.' };
  var addr = String(email || '').trim().toLowerCase();
  if (!isValidEmail_(addr)) return { success: false, message: 'Check the email address.' };
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (!ev) return same;

  var cache = CacheService.getScriptCache();
  var rk = 'relreq_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, eventId + '|' + addr)).substring(0, 22);
  var n = Number(cache.get(rk) || 0);
  if (n >= 3) return same;
  cache.put(rk, String(n + 1), 86400);

  try {
    var event = getEventById_(eventId);
    var sheet = openResponseSheet_(event);
    var rowNum = sheet ? findRsvpRowByEmail_(sheet, addr) : -1;
    if (rowNum < 2) return same;
    var guest = readGuestFromRow_(sheet, rowNum);
    var st = String(guest.status || '').trim().toLowerCase();
    if (!(st === '' || st === 'approved') || !guest.token) return same;
    var title = event.externalEventName || event.eventName;
    sendStormKingEmail_(addr, 'Release your seat: ' + title,
      'Hi ' + (guest.firstName || 'there') + ',\n\n' +
      'Thanks for letting us know you can\'t make ' + title + '. Use this link to release your seat, so we can offer it to someone on the waitlist:\n\n' +
      buildCancelUrl_(event, guest.token) + '\n\n' +
      'If you didn\'t ask for this, you can ignore it and your seat stays as it is.\n\nRegards,\nThe Storm King team');
  } catch (e) {
    Logger.log('requestSeatRelease: ' + e.message);
  }
  return same;
}
