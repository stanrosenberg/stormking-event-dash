/**
 * IntroContacts.gs · CODE_VERSION 79 · The best contact for an introduction,
 * per sponsor (Stan, 11/11: "make sure somewhere the event Dash includes the
 * best contact for an introduction, because once that's wired in ... as soon as
 * we get a survey response, wire that up to make an introduction come from that
 * event").
 *
 * WHO: for each sponsor of an event, the one person a guest gets introduced to.
 *   1. set on this event (Event Setup → Sponsors & intros), else
 *   2. set as the partner's default (same panel, "use for all their events"), else
 *   3. the first contact on the partner's Partner Hub page, else
 *   4. the sponsor's own team at their last event.
 * Spot's primary partner contact will slot in at step 3 once the Dash reads Spot.
 *
 * WHAT IT DRIVES: every row in the Event Intro Queue carries "Intro To" and
 * "Intro To Email", so the intro goes to the right person whichever way it's
 * sent. Until Spot sends event intros (turnOnSpotEventIntros), the Dash also
 * makes a Gmail DRAFT intro for each new opt-in: To the guest, CC the contact,
 * from Stan. Nothing sends on its own.
 *
 * WHEN: the 10-minute approvals sweep now checks recent events' post-event
 * surveys for new answers (one cheap row count per survey), so an intro is
 * queued within about 10 minutes of the answer instead of the next hourly run.
 */

var INTRO_CONTACT_SHEET_ = 'Sponsor Intro Contacts';
var INTRO_CONTACT_HEADERS_ = ['Event', 'Partner', 'Name', 'Email', 'Title', 'Set By', 'Set At'];
var INTRO_CONTACT_ALL_ = '*';   // Event = * : the partner's default for every event

function introContactSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(INTRO_CONTACT_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(INTRO_CONTACT_SHEET_);
    sh.getRange(1, 1, 1, INTRO_CONTACT_HEADERS_.length).setValues([INTRO_CONTACT_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function introContactRows_() {
  var sh = introContactSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, INTRO_CONTACT_HEADERS_.length).getValues().map(function (r, i) {
    return { row: i + 2, event: String(r[0] || ''), partner: String(r[1] || ''), name: String(r[2] || ''), email: String(r[3] || '').toLowerCase().trim(), title: String(r[4] || '') };
  });
}

function icNorm_(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

/** { name, email, title, source } for one sponsor of one event, or null. */
function resolveIntroContact_(ev, partner) {
  var slug = checkinSlug_(ev.eventName), p = icNorm_(partner), rows = [];
  try { rows = introContactRows_(); } catch (e) {}
  var pick = function (scope) { return rows.filter(function (r) { return r.event === scope && icNorm_(r.partner) === p && isValidEmail_(r.email); }).pop(); };
  var hit = pick(slug);
  if (hit) return { name: hit.name, email: hit.email, title: hit.title, source: 'Set for this event' };
  hit = pick(INTRO_CONTACT_ALL_);
  if (hit) return { name: hit.name, email: hit.email, title: hit.title, source: 'Partner default' };
  var others = introContactSuggestions_(ev, partner);
  return others.length ? others[0] : null;
}

/** Other people it could be: Partner Hub contacts, then their team at their last event. */
function introContactSuggestions_(ev, partner) {
  var out = [], seen = {};
  var add = function (o) { var e = String(o.email || '').toLowerCase(); if (!isValidEmail_(e) || seen[e]) return; seen[e] = 1; out.push({ name: o.name || '', email: e, title: o.title || '', source: o.source }); };
  try {
    var hubs = phRows_(), hub = Object.keys(hubs).map(function (k) { return hubs[k]; }).filter(function (h) { return phMatches_(partner, [h.partner].concat(h.aka || [])); })[0];
    ((hub && hub.contacts) || []).forEach(function (e) { add({ email: e, source: 'Partner Hub contact' }); });
  } catch (e1) {}
  try {
    var team = sponsorContactsFromEvents_(partner, []);
    var R = null;
    (team || []).forEach(function (e) {
      if (!R) { try { var evs = phEventsFor_(partner, []); R = evs.length ? buildRecap_(checkinSlug_(evs[0].eventName)) : null; } catch (e3) {} }
      var who = R ? (R.hostTeam || []).filter(function (x) { return String(x.email || '').toLowerCase() === e; })[0] : null;
      add({ email: e, name: who ? who.name : '', title: who ? who.title : '', source: 'Their team at a past event' });
    });
  } catch (e2) {}
  return out;
}

/** Staff (Event Setup → Sponsors & intros). */
function getSponsorIntroContacts(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var sponsors = (typeof sponsorListFor_ === 'function' ? sponsorListFor_(ev) : []) || [];
  return { success: true, event: ev.externalEventName || ev.eventName, spotOn: spotIntrosOn_(),
    sponsors: sponsors.map(function (sp) { return { partner: sp, contact: resolveIntroContact_(ev, sp), suggestions: introContactSuggestions_(ev, sp).slice(0, 4) }; }) };
}

/** Staff: set the intro contact for one sponsor. scope = 'event' (this event) or 'partner' (all their events). */
function saveSponsorIntroContact(eventId, partner, contact, scope) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  contact = contact || {};
  var email = String(contact.email || '').trim().toLowerCase();
  if (!isValidEmail_(email)) return { success: false, error: 'Add a valid email.' };
  if (email.split('@')[1] === String(CONFIG.APPROVER_DOMAIN || 'stormkingconsulting.co').toLowerCase()) return { success: false, error: 'That\'s a Storm King address. Pick someone at ' + partner + '.' };
  var key = scope === 'partner' ? INTRO_CONTACT_ALL_ : checkinSlug_(ev.eventName);
  var sh = introContactSheet_(), rows = introContactRows_();
  var vals = [key, String(partner).substring(0, 80), String(contact.name || '').trim().substring(0, 80), email, String(contact.title || '').trim().substring(0, 80), reviewerDisplayName_(getReviewerEmail_()), new Date()];
  var same = rows.filter(function (r) { return r.event === key && icNorm_(r.partner) === icNorm_(partner); })[0];
  if (same) sh.getRange(same.row, 1, 1, vals.length).setValues([vals]); else sh.appendRow(vals);
  return getSponsorIntroContacts(eventId);
}

// ───────────────────────── the intro draft (until Spot sends) ─────────────────────────

/** A Gmail draft intro from Stan: To the guest, CC the sponsor's contact. Never sent. */
function draftEventIntro_(ev, guest, partner, contact) {
  var first = function (n) { return String(n || '').trim().split(/\s+/)[0] || ''; };
  var gFirst = first(guest.name), cFirst = first(contact.name);
  var title = ev.externalEventName || ev.eventName;
  var subject = 'Intro: ' + (guest.name || guest.email) + (guest.company ? ' (' + guest.company + ')' : '') + ' and ' + (contact.name || partner) + ' (' + partner + ')';
  var body = 'Hi ' + (gFirst || 'there') + (cFirst ? ' and ' + cFirst : '') + ',\n\n' +
    'Thanks again for joining us at ' + title + '. ' + (gFirst || 'You') + ' mentioned being open to an introduction to ' + partner + ', so I wanted to connect you both here.\n\n' +
    (cFirst ? cFirst : 'The ' + partner + ' team') + (contact.title ? ' (' + contact.title + ')' : '') + ' is the right person at ' + partner + '. I\'ll let you two take it from here.\n\n' +
    'Regards,\nStan';
  var to = guest.email, cc = contact.email;
  if (isTestMode_()) { var r = testModeRoute_(to, subject); to = r.to; subject = r.subject; cc = ''; }
  var d = GmailApp.createDraft(to, subject, body, cc ? { cc: cc } : {});
  return d ? d.getId() : '';
}

// ───────────────────────── "as soon as we get a survey response" ─────────────────────────

/**
 * From the 10-minute approvals sweep: for events in the last 21 days with
 * sponsors, count the post-event survey's rows; when it grew, queue intros now.
 * The survey's sheet id is remembered so this stays one call per survey.
 */
function checkNewSurveyAnswers_() {
  if (isTestMode_()) return 0;
  var props = PropertiesService.getScriptProperties(), seen = {};
  try { seen = JSON.parse(props.getProperty('SURVEY_ROWS_SEEN') || '{}') || {}; } catch (e) {}
  var tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var since = Utilities.formatDate(new Date(Date.now() - 21 * 86400000), tz, 'yyyy-MM-dd');
  var queued = 0, keep = {};
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < since || d > today || !cleanSponsors_(ev.sponsors)) return;
    var slug = checkinSlug_(ev.eventName), s = seen[slug] || {};
    try {
      var sheet = s.id ? SpreadsheetApp.openById(s.id).getSheets()[0] : surveySheetFor_(ev);
      if (!sheet) { keep[slug] = s; return; }
      var n = sheet.getLastRow();
      if (n > (s.rows || 1)) queued += queueEventIntros_(ev).added;
      keep[slug] = { id: sheet.getParent().getId(), rows: n };
    } catch (e2) { keep[slug] = s; Logger.log('checkNewSurveyAnswers_ ' + slug + ': ' + e2.message); }
  });
  props.setProperty('SURVEY_ROWS_SEEN', JSON.stringify(keep));
  return queued;
}
