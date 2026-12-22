/**
 * EventIntros.gs · CODE_VERSION 78 · Post-event intros, handed to Spot
 * (Stan, 11/7: "automate the post event intro emails and log these in Spot so
 * Sarah doesn't need to do anything").
 *
 * WHO: guests who ASKED to meet a sponsor. That's the double opt-in we promise
 * members: the sponsor signed up to meet the room, the guest said yes.
 *   - a "Yes" to the post-event survey's introduction question, and
 *   - the "Open to an intro?" page linked from the missed-you email.
 * A partner ticking "need help following up" on their recap link is NOT a guest
 * opt-in, so that still becomes an Asana task for Stan, as today.
 *
 * WHAT THE DASH DOES: writes one row per guest x sponsor to an "Event Intro
 * Queue" tab on the Config sheet, after checking the guest has an email, came
 * to the event (or asked from the missed-you page while on the guest list) and
 * isn't on the Storm King Exclusion List. Rows read "Ready for Spot".
 *
 * WHAT SPOT DOES (needs the Spot change in 5-storm-spot/EVENT-INTROS-SPEC.md):
 * its events sync already reads this Config sheet every 2 hours. It picks up
 * Ready rows and, for each one, does what "Add person → Introduce now" does in
 * the app: the partner's Apollo Member Intro email goes to the guest with the
 * partner CC'd, the intro is logged with kind "event" and "member asked", and
 * the guest's Request emails for that partner stop. Spot skips anyone already
 * introduced to that partner, so a row can never send twice.
 *
 * Until Spot has that change, set nothing: the Dash keeps making the Asana
 * "Intro request" tasks for Stan exactly as before. Once it's live, run
 * turnOnSpotEventIntros once and the Asana tasks for these intros stop.
 */

var INTRO_QUEUE_SHEET_ = 'Event Intro Queue';
var INTRO_QUEUE_HEADERS_ = ['Key', 'Event', 'Event Date', 'Partner', 'Name', 'Email', 'Company', 'Title', 'Source', 'What They Said', 'Status', 'Detail', 'Added At', 'Intro To', 'Intro To Email', 'Draft Id', 'Logged To Tracker'];  // CV79: who at the sponsor (IntroContacts.gs); the draft, and when it was logged once sent

function spotIntrosOn_() {
  return PropertiesService.getScriptProperties().getProperty('SPOT_EVENT_INTROS') === 'on';
}
/** Run once from the editor when Spot's event-intro pickup is live. */
function turnOnSpotEventIntros() {
  PropertiesService.getScriptProperties().setProperty('SPOT_EVENT_INTROS', 'on');
  return 'Post-event intros now go to Spot (Event Intro Queue tab). Asana intro-request tasks for these stop.';
}
function turnOffSpotEventIntros() {
  PropertiesService.getScriptProperties().deleteProperty('SPOT_EVENT_INTROS');
  return 'Back to Asana tasks for post-event intro requests.';
}

function introQueueSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(INTRO_QUEUE_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(INTRO_QUEUE_SHEET_);
    sh.getRange(1, 1, 1, INTRO_QUEUE_HEADERS_.length).setValues([INTRO_QUEUE_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < INTRO_QUEUE_HEADERS_.length) {
    sh.getRange(1, 1, 1, INTRO_QUEUE_HEADERS_.length).setValues([INTRO_QUEUE_HEADERS_]).setFontWeight('bold');
  }
  return sh;
}

function introQueueRows_() {
  var sh = introQueueSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, INTRO_QUEUE_HEADERS_.length).getValues().map(function (r) {
    var o = {};
    INTRO_QUEUE_HEADERS_.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}

function introKey_(slug, partner, email, name) {
  return [slug, String(partner || '').toLowerCase().replace(/[^a-z0-9]/g, ''), String(email || name || '').toLowerCase().trim()].join('|');
}

/** Which of the event's sponsors an answer is about. */
function introPartnersFor_(ev, question, answer) {
  var sponsors = sponsorListFor_(ev);
  if (!sponsors.length) return [];
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  var named = function (text) { return sponsors.filter(function (sp) { var n = norm(sp); return n.length >= 3 && norm(text).indexOf(n) !== -1; }); };
  var inAnswer = named(answer);
  if (inAnswer.length) return inAnswer;            // checkbox answers name the sponsors
  var inQuestion = named(question);
  return inQuestion.length ? inQuestion : sponsors; // a plain "Yes" means everyone the question asked about
}

/**
 * Collect intro opt-ins for one event and add new ones to the queue.
 * Returns { added, held, rows }.
 */
function queueEventIntros_(ev) {
  var slug = checkinSlug_(ev.eventName);
  var R = buildRecap_(slug);
  if (!R || !R.success) return { added: 0, held: 0, rows: [] };
  var guests = [].concat(R.attendees || [], R.others || [], R.noShows || []);
  var byEmail = {}, byName = {};
  var clean = function (s) { return String(s || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); };
  guests.forEach(function (g) {
    if (g.email) byEmail[String(g.email).toLowerCase()] = g;
    var t = clean(g.name).split(' ');
    if (t.length >= 2) byName[t[0] + ' ' + t[t.length - 1]] = g;
  });
  var findGuest = function (name, email) {
    if (email && byEmail[String(email).toLowerCase()]) return byEmail[String(email).toLowerCase()];
    var t = clean(name).split(' ');
    return t.length >= 2 ? byName[t[0] + ' ' + t[t.length - 1]] || null : null;
  };
  var asks = [];
  // 1. Post-event survey: "open to an introduction" = Yes
  try {
    var sheet = surveySheetFor_(ev);
    if (sheet && sheet.getLastRow() > 1) {
      var data = sheet.getDataRange().getValues();
      var headers = data[0];
      var h = headers.map(function (x) { return String(x || '').trim().toLowerCase(); });
      var ni = h.indexOf('name'), ei = -1;
      h.forEach(function (x, i) { if (ei < 0 && x.indexOf('email') !== -1) ei = i; });
      for (var i = 1; i < data.length; i++) {
        surveyFollowUpRequests_(headers, data[i]).forEach(function (a) {
          if (a.kind !== 'intro') return;
          var name = ni >= 0 ? String(data[i][ni] || '').trim() : '';
          var email = ei >= 0 ? String(data[i][ei] || '').trim() : '';
          introPartnersFor_(ev, a.question, a.answer).forEach(function (partner) {
            asks.push({ partner: partner, name: name, email: email, source: 'Post-event survey', said: a.question + ' → ' + a.answer });
          });
        });
      }
    }
  } catch (e) { Logger.log('queueEventIntros_ survey ' + slug + ': ' + e.message); }
  // 2. Missed-you "Open to an intro?" page (on the guest list only)
  try {
    var ish = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName(INTRO_REQUESTS_SHEET_);
    if (ish && ish.getLastRow() > 1) {
      ish.getRange(2, 1, ish.getLastRow() - 1, INTRO_REQUESTS_HEADERS_.length).getValues().forEach(function (r) {
        if (String(r[0]) !== slug || String(r[7]) !== 'Yes') return;
        String(r[5] || '').split(/\s*[,;|]\s*/).filter(Boolean).forEach(function (partner) {
          asks.push({ partner: partner, name: String(r[3] || ''), email: String(r[2] || ''), source: 'Missed-you intro page', said: String(r[6] || '') || 'Asked for an intro' });
        });
      });
    }
  } catch (e2) { Logger.log('queueEventIntros_ intro page ' + slug + ': ' + e2.message); }
  if (!asks.length) return { added: 0, held: 0, rows: [] };

  var existing = {};
  introQueueRows_().forEach(function (r) { existing[String(r.Key)] = 1; });
  var sh = introQueueSheet_();
  var added = 0, held = 0, out = [];
  var title = ev.externalEventName || ev.eventName;
  var date = String(ev.eventDate || '').substring(0, 10);
  asks.forEach(function (a) {
    var g = findGuest(a.name, a.email);
    var email = String(a.email || (g && g.email) || '').toLowerCase();
    var key = introKey_(slug, a.partner, email, a.name);
    if (existing[key]) return;
    existing[key] = 1;
    var status = 'Ready for Spot', detail = '';
    if (!g && a.source === 'Post-event survey') { status = 'On hold'; detail = 'Couldn\'t match "' + a.name + '" to a guest. Add their email in the Email column and set Status to Ready for Spot.'; }
    else if (!isValidEmail_(email)) { status = 'On hold'; detail = 'No email for this guest.'; }
    else if (autoExcluded_(email)) { status = 'Skipped'; detail = 'On the Storm King Exclusion List.'; }
    // CV79: the best contact for the intro at this sponsor (IntroContacts.gs).
    var contact = null, draftId = ''; try { contact = resolveIntroContact_(ev, a.partner); } catch (ce) { Logger.log('Intro contact: ' + ce.message); }
    if (status === 'Ready for Spot' && !spotIntrosOn_()) {
      if (contact) {
        try { draftId = draftEventIntro_(ev, { name: (g && g.name) || a.name, email: email, company: (g && g.company) || '' }, a.partner, contact) || ''; detail = 'Gmail draft made: to the guest, CC ' + (contact.name || contact.email) + '. Send it from Drafts.'; }
        catch (de) { detail = 'Couldn\'t make the Gmail draft: ' + de.message; }
      } else detail = 'No intro contact for ' + a.partner + ' yet. Add one in Event Setup → Sponsors & intros.';
    }
    var row = [key, title, date, a.partner, (g && g.name) || a.name, email, (g && g.company) || '', (g && g.title) || '', a.source, String(a.said).substring(0, 500), status, detail, new Date(),
      contact ? (contact.name || '') : '', contact ? contact.email : '', draftId, ''];
    sh.appendRow(row);
    if (status === 'Ready for Spot') added++; else held++;
    out.push({ partner: a.partner, name: row[4], status: status, detail: detail });
  });
  if (added || held) {
    try {
      slackEventNote_(ev, (added ? added + ' guest' + (added === 1 ? '' : 's') + ' asked for a sponsor intro' + (spotIntrosOn_() ? '. Spot will send it.' : '. Asana task made for Stan.') : '') +
        (held ? (added ? ' ' : '') + held + ' intro request' + (held === 1 ? '' : 's') + ' need' + (held === 1 ? 's' : '') + ' a look (Event Intro Queue tab).' : ''), 'followups');
    } catch (se) {}
  }
  return { added: added, held: held, rows: out };
}

/** Hourly (from sweepEventFollowUps): events from the last 30 days. */
function queueRecentEventIntros_() {
  var tz = Session.getScriptTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var since = Utilities.formatDate(new Date(Date.now() - 30 * 86400000), tz, 'yyyy-MM-dd');
  var total = 0;
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < since || d > today || !cleanSponsors_(ev.sponsors)) return;
    try { total += queueEventIntros_(ev).added; } catch (e) { Logger.log('queueRecentEventIntros_ ' + ev.eventName + ': ' + e.message); }
  });
  return total;
}

/** Recap: this event's queued intros. */
function eventIntroQueueFor_(slug) {
  var ev = getEventByIdLite_(slug);
  if (!ev) return [];
  var title = ev.externalEventName || ev.eventName;
  return introQueueRows_().filter(function (r) { return String(r.Key).indexOf(slug + '|') === 0 || r.Event === title; })
    .map(function (r) { return { partner: String(r.Partner), name: String(r.Name), source: String(r.Source), status: String(r.Status), detail: String(r.Detail), introTo: String(r['Intro To'] || r['Intro To Email'] || '') }; });
}

/** Staff (recap): build the queue for this event now. */
function queueEventIntrosNow(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var r = queueEventIntros_(ev);
  return { success: true, added: r.added, held: r.held, queue: eventIntroQueueFor_(eventId), spotOn: spotIntrosOn_() };
}

// ───────────── CV79: sent intros → the Intro Tracker (so Spot logs them as event intros) ─────────────

var INTRO_TRACKER_DEFAULT_ = '1aoSKLtvohnc-IwO4LIHtbh47gwukjJHxHLz4UYSNVl8';  // "Intro Tracker (main version)"
var INTRO_TRACKER_TAB_ = 'all intros made';
var INTRO_DRAFT_COL_ = 16, INTRO_LOGGED_COL_ = 17;

function introTrackerId_() {
  return String(PropertiesService.getScriptProperties().getProperty('INTRO_TRACKER_SHEET_ID') || INTRO_TRACKER_DEFAULT_).trim();
}

/** M/D/YYYY, the tracker's own date format (Spot's import only reads that). */
function introTrackerDate_(d) {
  var p = Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd').split('-');
  return (+p[1]) + '/' + (+p[2]) + '/' + p[0];
}

/** The sent intro for this queue row: a message Stan sent to the guest with the contact CC'd, after the row was added. */
function introSentMessage_(row) {
  var guest = String(row.Email || '').toLowerCase(), cc = String(row['Intro To Email'] || '').toLowerCase();
  if (!guest) return null;
  var added = row['Added At'] instanceof Date ? row['Added At'].getTime() - 3600000 : 0;
  var threads = GmailApp.search('in:sent to:' + guest + ' newer_than:60d', 0, 10);
  for (var i = 0; i < threads.length; i++) {
    var msgs = threads[i].getMessages();
    for (var j = 0; j < msgs.length; j++) {
      var m = msgs[j], to = (m.getTo() + ',' + m.getCc()).toLowerCase();
      if (to.indexOf(guest) === -1 || m.getDate().getTime() < added) continue;
      if ((cc && to.indexOf(cc) !== -1) || String(m.getSubject()).toLowerCase().indexOf(String(row.Partner || '').toLowerCase()) !== -1) return m;
    }
  }
  return null;
}

/**
 * From the 10-minute sweep: for each Gmail-draft intro that is no longer a draft,
 * look for it in Sent. Sent → the queue row reads "Sent" with the date, which is
 * what Spot's events sync picks up to record it as an event intro linked to the
 * event (Evin's change, EVENT-INTROS-SPEC.md). A draft deleted without sending is
 * never counted. Optionally (Script Property LOG_INTROS_TO_TRACKER = on) it also
 * adds a row to the old Intro Tracker sheet; Spot stopped reading that sheet on a
 * schedule 10/20, so it's off by default.
 */
function logSentEventIntros_() {
  if (isTestMode_()) return 0;
  var sh = introQueueSheet_();
  if (sh.getLastRow() < 2) return 0;
  var rows = introQueueRows_(), cutoff = Date.now() - 45 * 86400000;
  var waiting = rows.map(function (r, i) { r._row = i + 2; return r; }).filter(function (r) {
    return r['Draft Id'] && !r['Logged To Tracker'] && (!(r['Added At'] instanceof Date) || r['Added At'].getTime() > cutoff);
  });
  if (!waiting.length) return 0;
  var drafts = {};
  GmailApp.getDrafts().forEach(function (d) { drafts[d.getId()] = 1; });
  var logged = 0;
  waiting.forEach(function (r) {
    if (drafts[String(r['Draft Id'])]) return;  // still waiting in Drafts
    var m = null;
    try { m = introSentMessage_(r); } catch (e) { Logger.log('logSentEventIntros_ search: ' + e.message); return; }
    if (!m) {
      // Gone from Drafts and not in Sent: deleted. After 2 days, stop looking.
      var age = r['Added At'] instanceof Date ? Date.now() - r['Added At'].getTime() : 0;
      if (age > 2 * 86400000) sh.getRange(r._row, INTRO_LOGGED_COL_).setValue('Not sent (draft deleted)');
      return;
    }
    var when = m.getDate(), evDate = String(r['Event Date'] || '').substring(0, 10).split('-');
    var eventText = String(r.Event || '') + (evDate.length === 3 ? ' (' + (+evDate[1]) + '/' + (+evDate[2]) + '/' + evDate[0] + ')' : '');
    var toTracker = PropertiesService.getScriptProperties().getProperty('LOG_INTROS_TO_TRACKER') === 'on';
    try {
      if (toTracker) {
        var tr = SpreadsheetApp.openById(introTrackerId_()).getSheetByName(INTRO_TRACKER_TAB_);
        if (!tr) throw new Error('No "' + INTRO_TRACKER_TAB_ + '" tab on the Intro Tracker.');
        tr.insertRowBefore(2);  // newest first, like the rows Sarah adds
        tr.getRange(2, 1, 1, 8).setValues([[String(r.Name || ''), String(r.Company || ''), String(r.Partner || ''), introTrackerDate_(when), '(Event Dash)', 'Event Intro', '', eventText]]);
      }
      sh.getRange(r._row, 11, 1, 2).setValues([['Sent', 'Sent ' + introTrackerDate_(when) + '. Spot records it as an event intro for ' + eventText + '.' + (toTracker ? ' Also added to the Intro Tracker.' : '')]]);
      sh.getRange(r._row, INTRO_LOGGED_COL_).setValue(when);
      logged++;
    } catch (te) { Logger.log('logSentEventIntros_: ' + te.message); }
  });
  return logged;
}
