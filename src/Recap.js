/**
 * Recap.gs · CODE_VERSION 77 · Post-event sponsor recap (Stan, 2026-10-23).
 *
 * One page per event at ?view=recap&event={slug} (internal link, staff only)
 * that turns the guest list and door check-in into the recap a sponsor gets:
 * attendance against target, show rate, the brands in the room, a seniority
 * mix, the attendee list (names optional) and Storm King's own notes. It
 * prints to PDF and copies as text or CSV, so it can go straight into a
 * renewal email or a QBR deck.
 *
 * Who counts as attended: anyone checked in at the door. Events run before
 * door check-in (CV74), or where nobody used it, fall back to the approved
 * list and the page says so, so a recap never overstates attendance.
 *
 * Brand-side vs. not uses the same screening as "Confirmed so far"
 * (LandingBrands.gs nonBrandReason_), and sponsors' own staff and Storm King
 * are listed separately instead of being counted as guests.
 *
 * CV77 EVENT NOTES: a running log per event on an "Event Notes" tab of the
 * Config spreadsheet (one row per note: type, text, optional guest, who wrote
 * it, when, whether it goes in the sponsor version, and done for follow-ups).
 * Anyone on the team can add notes from a phone during or after the event.
 * Types: Summary, Highlight, Follow-up, Intro request, Feedback, Other.
 * Summary and Highlight go in the sponsor version by default; the rest stay
 * internal unless switched on. A CV76 single notes box (RECAP_NOTES_{slug}
 * Script Property) is moved into the log as a Summary the first time it's read.
 */

var RECAP_NOTES_PREFIX_ = 'RECAP_NOTES_';

function recapSeniorityLabel_(n) {
  return n >= 5 ? 'C-suite / Founder' : n === 4 ? 'VP / Head of' : n === 3 ? 'Director' : 'Manager and other';
}

/** Staff: link to an event's recap page on the internal deployment. */
function getRecapLink(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  return { success: true, url: getInternalBaseUrl() + '?view=recap&event=' + checkinSlug_(ev.eventName) };
}

/** ?view=recap: staff only, checked at render and again on every data call. */
function doGetRecap_(e, eventId) {
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (!ev || !isStaffViewer_()) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:72px 20px;color:#17453F">' +
      '<h1 style="font-family:Georgia,serif;font-weight:600">' + (ev ? 'Sign in to see this recap' : 'Event not found') + '</h1>' +
      '<p style="color:#5E6B69">Open it from the Event Dash on the internal Storm King link.</p></div>');
  }
  var tpl = HtmlService.createTemplateFromFile('SponsorRecap');
  tpl.injectedEventId = eventId;
  return tpl.evaluate()
    .setTitle('Recap · ' + (ev.externalEventName || ev.eventName))
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Staff: everything the recap page shows. */
function getSponsorRecap(eventId) {
  requireStaff_();
  var out = buildRecap_(eventId);
  if (out && out.success) {
    // CV78: partner feedback and partner links, staff view only (PartnerRecap.gs).
    try { out.partnerFeedback = listPartnerFeedback_(checkinSlug_(out.event.internalName)); } catch (pfErr) { out.partnerFeedback = []; }
    try { out.partnerLinks = listPartnerRecapLinks_(checkinSlug_(out.event.internalName)); } catch (plErr) { out.partnerLinks = []; }
    // CV78 speed: photos, follow-up requests and the checklist come with the recap (one round trip, not four).
    var slug78 = checkinSlug_(out.event.internalName);
    try { out.assets = listEventAssets_(slug78, false); } catch (aErr) { out.assets = { items: [], folderUrl: '' }; }
    try { out.followUps = surveyFollowUpsData_(slug78); } catch (fErr) { out.followUps = null; }
    try { out.checklist = postEventChecklist_(slug78, out); } catch (cErr) { out.checklist = null; }
    // Emails stay off this page; the CRM export (getRecapContacts) is the one place they come out.
    [out.attendees, out.others, out.hostTeam, out.noShows].forEach(function (l) { (l || []).forEach(function (p) { delete p.email; }); });
  }
  return out;
}

/**
 * CV78: the recap itself, without the staff check, so the partner page
 * (PartnerRecap.gs, key-protected) can build from the same numbers. Person
 * objects carry row and email here; the partner page strips email unless that
 * link allows it, and the staff page never shows email except in the CRM export.
 */
function buildRecap_(eventId) {
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);

  var out = {
    success: true,
    event: {
      title: ev.externalEventName || ev.eventName,
      internalName: ev.eventName,
      row: ev.row,
      type: ev.eventType || '',
      date: ev.eventDate || '',
      time: ev.startTime ? formatTimeForDisplay_(ev.startTime) : '',
      venue: ev.venue || '',
      city: ev.city || '',
      sponsors: cleanSponsors_(ev.sponsors) || '',
      target: Number(ev.targetAttendees) || 0,
      audience: ev.audience || ''
    },
    counts: { requested: 0, approved: 0, checkedIn: 0, waitlisted: 0, declined: 0, cancelled: 0, walkIns: 0 },
    attendanceRecorded: false,
    attendees: [],      // brand-side guests (attended, or approved if not recorded)
    others: [],         // agencies, consultants, fractional (same rule as the LP)
    hostTeam: [],       // sponsor staff and Storm King
    noShows: [],        // approved but not checked in (only when recorded)
    brands: [],
    seniority: [],
    notes: listEventNotes_(slug),
    viewer: reviewerDisplayName_(getReviewerEmail_())
  };
  if (!ev.responseSheetUrl) return out;

  var data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues();
  if (data.length < 2) return out;
  var c = checkinCols_(data[0]);
  var statusIdx = statusColIndexFromHeaders_(data[0]);
  var h = data[0].map(function (x) { return String(x || '').trim().toLowerCase(); });
  var reviewedByIdx = h.indexOf(String(RSVP_COLS.REVIEWED_BY).toLowerCase());

  // Latest row per guest wins, as everywhere else.
  var latest = {}, order = [];
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    var name = c.first >= 0 ? (String(r[c.first] || '') + ' ' + String(c.last >= 0 ? r[c.last] || '' : '')).trim()
                            : String(c.name >= 0 ? r[c.name] || '' : '').trim();
    var email = c.email >= 0 ? String(r[c.email] || '').trim().toLowerCase() : '';
    var key = email || name.toLowerCase();
    if (!key) continue;
    if (!latest[key]) order.push(key);
    latest[key] = { row: r, name: name, email: email, rowNum: i + 1 };
  }

  var excludes = buildBrandExcludes_(ev, []);
  var surveyCats = {};
  try { surveyCats = memberSurveyCategories_(); } catch (sErr) {}
  var allowNorms = [];
  try { allowNorms = splitBrandList_(PropertiesService.getScriptProperties().getProperty('LP_BRAND_ALLOW') || '').map(normBrand_); } catch (aErr) {}

  var approvedRows = [];
  order.forEach(function (k) {
    var g = latest[k], r = g.row;
    var st = statusIdx >= 0 ? String(r[statusIdx] || '').trim().toLowerCase() : '';
    out.counts.requested++;
    if (st === 'waitlisted') out.counts.waitlisted++;
    else if (st === 'declined' || st === 'at capacity') out.counts.declined++;
    else if (st === 'cancelled') out.counts.cancelled++;
    if (!rowIsAttending_(r, statusIdx)) return;
    out.counts.approved++;
    var checked = c.checked >= 0 && !!r[c.checked];
    if (checked) out.counts.checkedIn++;
    if (reviewedByIdx >= 0 && String(r[reviewedByIdx] || '').indexOf('walk-in') === 0) out.counts.walkIns++;
    approvedRows.push({ g: g, checked: checked });
  });
  out.attendanceRecorded = out.counts.checkedIn > 0;

  var brands = {}, tiers = {};
  approvedRows.forEach(function (x) {
    var r = x.g.row;
    var company = c.org >= 0 ? String(r[c.org] || '').trim() : '';
    var title = c.title >= 0 ? String(r[c.title] || '').trim() : '';
    var person = { name: x.g.name, title: title, company: company, row: x.g.rowNum, email: x.g.email, checked: x.checked };
    if (out.attendanceRecorded && !x.checked) { out.noShows.push(person); return; }

    var norm = normBrand_(cleanBrandName_(company) || company);
    if (norm && isExcludedBrand_(norm, excludes)) { out.hostTeam.push(person); return; }
    var reason = nonBrandReason_(company, title, x.g.email, surveyCats, allowNorms);
    if (reason) { person.reason = reason; out.others.push(person); return; }

    var sen = titleSeniority_(title);
    person.seniority = recapSeniorityLabel_(sen);
    out.attendees.push(person);
    tiers[person.seniority] = (tiers[person.seniority] || 0) + 1;
    var display = cleanBrandName_(company);
    if (display) {
      var bn = normBrand_(display);
      if (!brands[bn]) brands[bn] = { name: display, people: 0 };
      brands[bn].people++;
    }
  });

  var bySen = function (a, b) { return titleSeniority_(b.title) - titleSeniority_(a.title) || a.company.localeCompare(b.company); };
  out.attendees.sort(bySen);
  out.others.sort(bySen);
  out.noShows.sort(bySen);
  out.brands = Object.keys(brands).map(function (k) { return brands[k]; })
    .sort(function (a, b) { return b.people - a.people || a.name.localeCompare(b.name); });
  out.seniority = ['C-suite / Founder', 'VP / Head of', 'Director', 'Manager and other']
    .map(function (label) { return { label: label, count: tiers[label] || 0 }; });
  return out;
}

// ─────────────────────────────── CV77: event notes ───────────────────────────────

var EVENT_NOTES_SHEET_ = 'Event Notes';
var EVENT_NOTES_HEADERS_ = ['Event', 'Note ID', 'Created', 'Author', 'Type', 'Guest', 'Company', 'Note', 'In sponsor recap', 'Done', 'Updated', 'Asana Task'];  // CV78: Asana Task
var EVENT_NOTE_TYPES_ = ['Summary', 'Highlight', 'Follow-up', 'Intro request', 'Feedback', 'Other'];

function eventNotesSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(EVENT_NOTES_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(EVENT_NOTES_SHEET_);
    sh.getRange(1, 1, 1, EVENT_NOTES_HEADERS_.length).setValues([EVENT_NOTES_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function noteFromRow_(r) {
  var when = r[2] instanceof Date ? Utilities.formatDate(r[2], Session.getScriptTimeZone(), 'MMM d, h:mm a') : String(r[2] || '');
  return {
    id: String(r[1]), created: when, author: String(r[3] || ''), type: String(r[4] || 'Other'),
    guest: String(r[5] || ''), company: String(r[6] || ''), text: String(r[7] || ''),
    share: String(r[8]).toLowerCase() === 'yes' || r[8] === true, done: String(r[9]).toLowerCase() === 'yes' || r[9] === true,
    asanaUrl: String(r[11] || '')
  };
}

/** All notes for an event, oldest first. Moves a CV76 notes box into the log once. */
function listEventNotes_(slug) {
  var props = PropertiesService.getScriptProperties();
  var legacy = props.getProperty(RECAP_NOTES_PREFIX_ + slug);
  if (legacy && legacy.trim()) {
    eventNotesSheet_().appendRow([slug, Utilities.getUuid().substring(0, 8), new Date(), 'Earlier notes', 'Summary', '', '', legacy, 'Yes', 'No', new Date()]);
    props.deleteProperty(RECAP_NOTES_PREFIX_ + slug);
  }
  var sh = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName(EVENT_NOTES_SHEET_);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, EVENT_NOTES_HEADERS_.length).getValues()
    .filter(function (r) { return String(r[0]) === slug && String(r[1]); })
    .map(noteFromRow_);
}

function cleanNoteInput_(n) {
  var type = EVENT_NOTE_TYPES_.indexOf(n && n.type) !== -1 ? n.type : 'Other';
  var text = String((n && n.text) || '').trim().substring(0, 5000);
  return {
    type: type, text: text,
    guest: String((n && n.guest) || '').trim().substring(0, 120),
    company: String((n && n.company) || '').trim().substring(0, 120),
    share: n && typeof n.share === 'boolean' ? n.share : (type === 'Summary' || type === 'Highlight')
  };
}

/** Staff: add a note. Returns the event's full note list. */
function addEventNote(eventId, note) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var n = cleanNoteInput_(note);
  if (!n.text) return { success: false, error: 'Write a note first.' };
  var slug = checkinSlug_(ev.eventName);
  var lock = LockService.getScriptLock();
  try { lock.waitLock(10000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    var now = new Date();
    eventNotesSheet_().appendRow([slug, Utilities.getUuid().substring(0, 8), now, reviewerDisplayName_(getReviewerEmail_()),
      n.type, n.guest, n.company, n.text, n.share ? 'Yes' : 'No', 'No', now]);
  } finally { lock.releaseLock(); }
  return { success: true, notes: listEventNotes_(slug) };
}

/** Staff: change a note (text, type, guest, share, done). */
function updateEventNote(eventId, noteId, patch) {
  requireStaff_();
  return editEventNote_(eventId, noteId, function (sh, rowNum, r) {
    var p = patch || {};
    if (p.text !== undefined || p.type !== undefined || p.guest !== undefined) {
      var n = cleanNoteInput_({ type: p.type !== undefined ? p.type : r[4], text: p.text !== undefined ? p.text : r[7],
        guest: p.guest !== undefined ? p.guest : r[5], company: p.company !== undefined ? p.company : r[6], share: true });
      if (!n.text) throw new Error('A note can\'t be empty. Delete it instead.');
      r[4] = n.type; r[5] = n.guest; r[6] = n.company; r[7] = n.text;
    }
    if (typeof p.share === 'boolean') r[8] = p.share ? 'Yes' : 'No';
    if (typeof p.done === 'boolean') r[9] = p.done ? 'Yes' : 'No';
    r[10] = new Date();
    sh.getRange(rowNum, 1, 1, EVENT_NOTES_HEADERS_.length).setValues([r]);
  });
}

/** CV78: the event-day bar on the recap. Staff only; just the two counts. */
function getEventDayStatus(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { success: false };
  var data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues();
  if (data.length < 2) return { success: true, approved: 0, checkedIn: 0 };
  var c = checkinCols_(data[0]), statusIdx = statusColIndexFromHeaders_(data[0]);
  var seen = {}, approved = 0, checked = 0;
  for (var i = data.length - 1; i >= 1; i--) {
    var r = data[i];
    if (!rowIsAttending_(r, statusIdx)) continue;
    var k = (c.email >= 0 ? String(r[c.email] || '').toLowerCase() : '') || (String(r[c.first] || '') + String(r[c.last] || '')).toLowerCase();
    if (!k || seen[k]) continue;
    seen[k] = 1; approved++;
    if (c.checked >= 0 && r[c.checked]) checked++;
  }
  return { success: true, approved: approved, checkedIn: checked, at: new Date().toISOString() };
}

/** CV78: remember the Asana task made from a note (AsanaTasks.gs). */
function setEventNoteAsanaUrl_(eventId, noteId, url) {
  return editEventNote_(eventId, noteId, function (sh, rowNum, r) {
    if (String(sh.getRange(1, 12).getValue() || '') !== 'Asana Task') sh.getRange(1, 12).setValue('Asana Task').setFontWeight('bold');
    r[11] = url;
    sh.getRange(rowNum, 1, 1, EVENT_NOTES_HEADERS_.length).setValues([r]);
  });
}

/** Staff: delete a note. */
function deleteEventNote(eventId, noteId) {
  requireStaff_();
  return editEventNote_(eventId, noteId, function (sh, rowNum) { sh.deleteRow(rowNum); });
}

function editEventNote_(eventId, noteId, fn) {
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);
  var lock = LockService.getScriptLock();
  try { lock.waitLock(10000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    var sh = eventNotesSheet_();
    var vals = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, EVENT_NOTES_HEADERS_.length).getValues() : [];
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]) === slug && String(vals[i][1]) === String(noteId)) {
        try { fn(sh, i + 2, vals[i]); } catch (err) { return { success: false, error: err.message }; }
        return { success: true, notes: listEventNotes_(slug) };
      }
    }
    return { success: false, error: 'That note was already removed.', notes: listEventNotes_(slug) };
  } finally { lock.releaseLock(); }
}
