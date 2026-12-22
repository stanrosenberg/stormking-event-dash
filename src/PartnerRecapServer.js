/**
 * PartnerRecap.gs · CODE_VERSION 78 · After-event follow-up (Stan & Kristen weekly sync, 2026-10-29).
 *
 * 1. FIXING ATTENDANCE AFTER THE FACT. Some guests come in without being
 *    checked in at the door (Alermy and Gibson Guitars at the 10/28 LA dinner).
 *    From the staff recap: "They came" on anyone in the didn't-come list, and
 *    "Add someone who came" for a guest who was never on the list. Both write
 *    the same Checked In At column the door page uses, so the recap, show rate
 *    and (after the nightly rebuild) Attendance History all agree. "Undo" clears it.
 *
 * 2. PARTNER FOLLOW-UP PAGE. A key-protected link per partner
 *    (?view=partnerrecap&event={slug}&k={key}), no sign-in, made from the staff
 *    recap. The partner sees who attended (name, title, company, LinkedIn when
 *    the Face Book has it) and, for each person, records:
 *      Conversation quality   High / Medium / Low
 *      Need help following up Yes / No
 *      Notes
 *    Saved on a "Partner Feedback" tab of the Config spreadsheet. When a partner
 *    switches "Need help" to Yes, the team gets a Slack post. Staff see every
 *    partner's answers on the internal recap.
 *    Guest emails are NOT on the partner page unless the link was made with
 *    "Include attendee emails" ticked (off by default; only tick it when the
 *    guests agreed to share contact details with that partner).
 *    Links can be turned off one at a time.
 *
 * 3. CRM EXPORT. getRecapContacts (staff only) returns everyone approved, with
 *    email, attended yes/no and LinkedIn, for Sarah to load into the CRM and
 *    for targeting future invitations.
 *
 * Script Property per event: PARTNER_RECAP_{slug} = JSON
 *   { "<key>": { partner: "Opensend", emails: false, created: ISO, by: "Stan", off: false } }
 */

var PARTNER_RECAP_PREFIX_ = 'PARTNER_RECAP_';
var PARTNER_FEEDBACK_SHEET_ = 'Partner Feedback';
var PARTNER_FEEDBACK_HEADERS_ = ['Event', 'Partner', 'Link Key', 'Guest Row', 'Guest', 'Company', 'Quality', 'Needs Help', 'Notes', 'Updated', 'Slack Sent', 'Asana Task', 'Meeting Booked'];

// ───────────────────────────── 1. attendance fixes ─────────────────────────────

/** The event's start, used as the check-in stamp for a correction made later. */
function recapCheckinStamp_(ev) {
  var d = ev && ev.eventDate ? new Date(String(ev.eventDate).substring(0, 10) + 'T19:00:00') : null;
  return (d && !isNaN(d) && d < new Date()) ? d : new Date();
}

/** Staff: mark a guest on the approved list as attended (or undo it). */
function setRecapAttended(eventId, sheetRow, attended) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { success: false, error: 'Event not found.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
    var rowNum = parseInt(sheetRow, 10);
    if (!(rowNum > 1) || rowNum > sheet.getLastRow()) return { success: false, error: 'Guest not found.' };
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var rowVals = sheet.getRange(rowNum, 1, 1, headers.length).getValues()[0];
    if (!rowIsAttending_(rowVals, statusColIndexFromHeaders_(headers))) return { success: false, error: 'That guest isn\'t on the approved list.' };
    var col = findOrCreateResponseCol_(sheet, CHECKIN_COL);
    sheet.getRange(rowNum, col).setValue(attended ? recapCheckinStamp_(ev) : '');
  } finally { lock.releaseLock(); }
  return getSponsorRecap(eventId);
}

/** Staff: someone came who was never on the list. Same as a door walk-in. */
function addRecapAttendee(eventId, guest) {
  requireStaff_();
  var slug = String(eventId || '');
  var key = checkinKeyFor_(slug);
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '').substring(0, 20);
    PropertiesService.getScriptProperties().setProperty(CHECKIN_PROP_PREFIX + slug, key);
  }
  var res = addWalkIn(slug, key, guest);
  if (!res || !res.success) return res;
  try {
    var ev = getEventByIdLite_(slug);
    var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
    var f = {};
    f[RSVP_COLS.REVIEWED_BY] = 'walk-in (added from recap by ' + reviewerDisplayName_(getReviewerEmail_()) + ')';
    f[CHECKIN_COL] = recapCheckinStamp_(ev);
    setResponseFields_(sheet, res.row, f);
  } catch (e) {}
  return getSponsorRecap(eventId);
}

// ───────────────────────────── 3. CRM export ─────────────────────────────

/** Staff: everyone approved, with email, for the CRM. Tab-separated with a header row. */
function getRecapContacts(eventId) {
  requireStaff_();
  var R = buildRecap_(eventId);
  if (!R || !R.success) return R;
  var enrich = {};
  try { enrich = getEnrichmentData_(R.event.internalName) || {}; } catch (e) {}
  var rows = [['Event', 'Event Date', 'Name', 'Title', 'Company', 'Email', 'Attended', 'Group', 'LinkedIn']];
  var add = function (list, group, attended) {
    (list || []).forEach(function (p) {
      var en = enrich[String(p.name || '').toLowerCase()] || {};
      rows.push([R.event.title, String(R.event.date || '').substring(0, 10), p.name, p.title || '', p.company || '', p.email || '',
        attended, group, en.linkedinUrl || '']);
    });
  };
  var att = R.attendanceRecorded ? 'Yes' : 'Not recorded';
  add(R.attendees, 'Brand-side', att);
  add(R.others, 'Agency / consultant', att);
  add(R.hostTeam, 'Sponsor / Storm King', att);
  add(R.noShows, 'Brand-side', 'No');
  return {
    success: true,
    count: rows.length - 1,
    tsv: rows.map(function (r) { return r.map(function (v) { return String(v == null ? '' : v).replace(/[\t\n\r]/g, ' '); }).join('\t'); }).join('\n')
  };
}

// ───────────────────────────── 2. partner links ─────────────────────────────

function partnerLinksFor_(slug) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(PARTNER_RECAP_PREFIX_ + slug) || '{}') || {}; }
  catch (e) { return {}; }
}
function savePartnerLinks_(slug, links) {
  PropertiesService.getScriptProperties().setProperty(PARTNER_RECAP_PREFIX_ + slug, JSON.stringify(links));
}
function partnerRecapUrl_(slug, key) {
  return getWebAppUrl().split('?')[0] + '?view=partnerrecap&event=' + slug + '&k=' + key;
}
/** For the staff recap: every link made for this event. */
function listPartnerRecapLinks_(slug) {
  var links = partnerLinksFor_(slug);
  return Object.keys(links).map(function (k) {
    var l = links[k];
    return { key: k, partner: l.partner, emails: !!l.emails, off: !!l.off, created: l.created || '', by: l.by || '', url: partnerRecapUrl_(slug, k) };
  }).sort(function (a, b) { return a.partner.localeCompare(b.partner); });
}

/** Staff: make (or return the existing) follow-up link for a partner. */
function getPartnerRecapLink(eventId, partner, includeEmails) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  partner = String(partner || '').trim().substring(0, 80);
  if (!partner) return { success: false, error: 'Which partner is this link for?' };
  var slug = checkinSlug_(ev.eventName);
  var links = partnerLinksFor_(slug);
  var key = null;
  Object.keys(links).forEach(function (k) {
    if (!links[k].off && links[k].partner.toLowerCase() === partner.toLowerCase() && !!links[k].emails === !!includeEmails) key = k;
  });
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '').substring(0, 20);
    links[key] = { partner: partner, emails: !!includeEmails, created: new Date().toISOString(), by: reviewerDisplayName_(getReviewerEmail_()), off: false };
    savePartnerLinks_(slug, links);
  }
  return { success: true, url: partnerRecapUrl_(slug, key), links: listPartnerRecapLinks_(slug) };
}

/** Staff: turn a partner link off (the page then says the link isn't valid). */
function turnOffPartnerRecapLink(eventId, key) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);
  var links = partnerLinksFor_(slug);
  if (links[key]) { links[key].off = true; savePartnerLinks_(slug, links); }
  return { success: true, links: listPartnerRecapLinks_(slug) };
}

function partnerLinkOk_(slug, key) {
  var l = key ? partnerLinksFor_(slug)[key] : null;
  return (l && !l.off) ? l : null;
}

function doGetPartnerRecap_(e, eventId) {
  var key = (e && e.parameter && e.parameter.k) || '';
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (!ev || !partnerLinkOk_(eventId, key)) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:72px 20px;color:#17453F">' +
      '<h1 style="font-family:Georgia,serif;font-weight:600">This link isn\'t active</h1>' +
      '<p style="color:#5E6B69">Ask the Storm King team for a current link.</p></div>');
  }
  var tpl = HtmlService.createTemplateFromFile('PartnerRecap');
  tpl.injectedEventId = eventId;
  tpl.injectedKey = key;
  return tpl.evaluate()
    .setTitle('Recap · ' + (ev.externalEventName || ev.eventName))
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Partner page data: who attended, plus this partner's saved answers. */
function getPartnerRecapData(eventId, key) {
  var link = partnerLinkOk_(eventId, key);
  if (!link) return { success: false, error: 'This link isn\'t active.' };
  var R = buildRecap_(eventId);
  if (!R || !R.success) return { success: false, error: 'Event not found.' };
  var enrich = {};
  try { enrich = getEnrichmentData_(R.event.internalName) || {}; } catch (e) {}
  var mine = {};
  listPartnerFeedback_(eventId).forEach(function (f) { if (f.key === key) mine[f.row] = f; });
  var people = [].concat(R.attendees || [], R.others || []).map(function (p) {
    var en = enrich[String(p.name || '').toLowerCase()] || {};
    var f = mine[p.row] || {};
    return {
      row: p.row, name: p.name, title: p.title || '', company: p.company || '',
      linkedin: en.linkedinUrl || '', email: link.emails ? (p.email || '') : '', hasPhoto: !!en.photoFileId,
      quality: f.quality || '', needsHelp: f.needsHelp || '', notes: f.notes || '', meeting: f.meeting || ''
    };
  }).sort(function (a, b) { return a.company.localeCompare(b.company) || a.name.localeCompare(b.name); });
  return {
    success: true,
    partner: link.partner,
    emails: !!link.emails,
    attendanceRecorded: R.attendanceRecorded,
    event: { title: R.event.title, date: R.event.date, venue: R.event.venue, city: R.event.city, sponsors: R.event.sponsors },
    counts: { attended: R.attendanceRecorded ? R.counts.checkedIn : R.counts.approved, brands: R.brands.length },
    // CV78: this link is now the external (sponsor) recap, so it carries the
    // sponsor-safe summary too: numbers, brands, seniority and the notes
    // switched on for the sponsor recap. No no-shows, internal notes or emails.
    summary: {
      attended: R.attendanceRecorded ? R.counts.checkedIn : R.counts.approved,
      target: R.event.target || 0,
      brandSide: (R.attendees || []).length,
      brands: (R.brands || []).map(function (b) { return { name: b.name, people: b.people }; }),
      seniority: R.seniority || [],
      notes: (R.notes || []).filter(function (n) { return n.share; }).map(function (n) { return { type: n.type, text: n.text }; })
    },
    people: people,
    scorecard: (function () { try { var s = eventScorecard_(eventId, link.partner, R); return s ? { intros: s.intros, meetings: s.meetings, showRate: s.showRate, seniorPct: s.seniorPct, rating: s.rating } : null; } catch (e) { return null; } })(),  // 11/7: Workflow.gs
    assets: (function () { try { return listEventAssets_(eventId, true); } catch (e) { return { items: [], folderUrl: '' }; } })()  // CV78: EventAssets.gs
  };
}

function partnerFeedbackSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(PARTNER_FEEDBACK_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(PARTNER_FEEDBACK_SHEET_);
    sh.getRange(1, 1, 1, PARTNER_FEEDBACK_HEADERS_.length).setValues([PARTNER_FEEDBACK_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < PARTNER_FEEDBACK_HEADERS_.length) {
    sh.getRange(1, 1, 1, PARTNER_FEEDBACK_HEADERS_.length).setValues([PARTNER_FEEDBACK_HEADERS_]).setFontWeight('bold');  // 11/7: Meeting Booked
  }
  return sh;
}

/** Every partner answer for an event (staff recap and the partner page). */
function listPartnerFeedback_(slug) {
  var sh = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName(PARTNER_FEEDBACK_SHEET_);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, PARTNER_FEEDBACK_HEADERS_.length).getValues()
    .filter(function (r) { return String(r[0]) === slug; })
    .map(function (r) {
      return {
        partner: String(r[1] || ''), key: String(r[2] || ''), row: Number(r[3]) || 0, guest: String(r[4] || ''), company: String(r[5] || ''),
        quality: String(r[6] || ''), needsHelp: String(r[7] || ''), notes: String(r[8] || ''), asanaUrl: String(r[11] || ''), meeting: String(r[12] || ''),
        updated: r[9] instanceof Date ? Utilities.formatDate(r[9], Session.getScriptTimeZone(), 'MMM d, h:mm a') : String(r[9] || '')
      };
    });
}

/**
 * Partner page: save one person's answers. patch = { quality, needsHelp, notes }.
 * A first "Yes" on Need help posts to Slack once.
 */
function savePartnerFeedback(eventId, key, sheetRow, patch) {
  var link = partnerLinkOk_(eventId, key);
  if (!link) return { success: false, error: 'This link isn\'t active.' };
  var R = buildRecap_(eventId);
  if (!R || !R.success) return { success: false, error: 'Event not found.' };
  var rowNum = parseInt(sheetRow, 10);
  var person = [].concat(R.attendees || [], R.others || []).filter(function (p) { return p.row === rowNum; })[0];
  if (!person) return { success: false, error: 'That guest isn\'t on this list.' };
  patch = patch || {};
  var q = ['High', 'Medium', 'Low', ''].indexOf(patch.quality) !== -1 ? patch.quality : undefined;
  var h = ['Yes', 'No', ''].indexOf(patch.needsHelp) !== -1 ? patch.needsHelp : undefined;
  var notes = patch.notes !== undefined ? String(patch.notes || '').trim().substring(0, 2000) : undefined;
  var mtg = ['Yes', 'No', ''].indexOf(patch.meeting) !== -1 ? patch.meeting : undefined;  // 11/7: "Did it turn into a meeting?"

  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  var sendSlack = false, rec;
  try {
    var sh = partnerFeedbackSheet_();
    var n = sh.getLastRow();
    var vals = n > 1 ? sh.getRange(2, 1, n - 1, PARTNER_FEEDBACK_HEADERS_.length).getValues() : [];
    var at = -1;
    for (var i = 0; i < vals.length; i++) if (String(vals[i][0]) === eventId && String(vals[i][2]) === key && Number(vals[i][3]) === rowNum) { at = i; break; }
    rec = at >= 0 ? vals[at] : [eventId, link.partner, key, rowNum, person.name, person.company, '', '', '', '', '', '', ''];
    while (rec.length < PARTNER_FEEDBACK_HEADERS_.length) rec.push('');
    if (mtg !== undefined) rec[12] = mtg;
    if (q !== undefined) rec[6] = q;
    if (h !== undefined) rec[7] = h;
    if (notes !== undefined) rec[8] = notes;
    rec[9] = new Date();
    if (rec[7] === 'Yes' && !rec[10]) { sendSlack = true; rec[10] = new Date(); }
    if (at >= 0) sh.getRange(at + 2, 1, 1, rec.length).setValues([rec]);
    else sh.appendRow(rec);
  } finally { lock.releaseLock(); }

  var taskMade = false;
  if (sendSlack) {
    // CV78: and an Asana task for Stan (AsanaTasks.gs). Stamped so it's made once.
    try {
      var ev = getEventByIdLite_(eventId);
      var task = followUpTaskForPartnerHelp_(ev, link.partner, person, rec[6], rec[8]);
      if (task && task.success) {
        taskMade = true;
        var sh2 = partnerFeedbackSheet_();
        if (String(sh2.getRange(1, 12).getValue() || '') !== 'Asana Task') sh2.getRange(1, 12).setValue('Asana Task').setFontWeight('bold');
        var all = sh2.getRange(2, 1, Math.max(1, sh2.getLastRow() - 1), 4).getValues();
        for (var j = all.length - 1; j >= 0; j--) if (String(all[j][0]) === eventId && String(all[j][2]) === key && Number(all[j][3]) === rowNum) { sh2.getRange(j + 2, 12).setValue(task.url); break; }
      }
    } catch (ae) { Logger.log('Partner follow-up Asana task failed: ' + ae.message); }
    try {
      slackNow_('partnerhelp', { text: '*' + link.partner + '* wants help following up with ' + person.name + (person.company ? ' (' + person.company + ')' : '') + ' from ' + R.event.title + '.' +
        (taskMade ? ' Asana task made for Stan.' : '') });
    } catch (se) { Logger.log('Partner feedback Slack failed: ' + se.message); }
  }
  return { success: true, saved: { quality: rec[6], needsHelp: rec[7], notes: rec[8] } };
}
