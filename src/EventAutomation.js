/**
 * EventAutomation.gs · CODE_VERSION 78 · Reminders and workflow fixes
 * (Stan, 11/1: "make all these event dash fixes").
 *
 * Per event, set in Event Setup → Before the event → Reminders & follow-ups:
 *
 * 1. WEEK-OUT NOTE ("Still on for Tuesday?"), 6–7 days before, to every approved
 *    guest, with the "can't make it?" link so seats come back early.
 * 2. DAY-BEFORE REMINDER, 1 day before. Uses the event's own Day-Before
 *    Reminder doc (the copy the team already customises per room), falling back
 *    to the generated reminder, then to a plain default. Held, with a warning to
 *    Stan, when the venue is missing or the copy still has a [PLACEHOLDER].
 * 3. SPONSOR GUEST BRIEF, 2 days before: a Gmail draft to Stan with approved
 *    guests' names, titles, companies and LinkedIn (no emails), ready to forward.
 *    Always a draft, never sent.
 * 4. POST-EVENT SURVEY NUDGE, 3 days after, to guests who came and haven't
 *    answered the survey.
 * 5. APOLLO: within 10 minutes of a guest being approved, they're stopped in
 *    that event's Apollo invite sequence, so nobody who RSVP'd gets a "last call". Needs
 *    APOLLO_API_KEY and the sequence name or ID in the event's settings.
 *
 * Each email is Off, Gmail drafts (default) or Send automatically. Emails go to
 * stan@ with guests in BCC, like the post-event drafts. Skipped: cancelled,
 * waitlisted or pending guests, anyone who declined the calendar invite, and
 * Storm King addresses. (History: CV60 removed an older automatic reminder
 * because reminders are customised per room. This one reads that per-room doc
 * and defaults to drafts, so nothing goes out unseen unless Stan switches an
 * event to Send automatically.)
 *
 * Settings and "done" stamps live on an "Event Automation" tab of the Config
 * sheet, not in Script Properties. Install once: installEventAutomation (daily
 * ~9am). The same run tidies per-event Script Properties for events more than
 * 180 days old, on the 1st of each month.
 */

var AUTO_SHEET_ = 'Event Automation';
var AUTO_HEADERS_ = ['Event', 'Reminders', 'Survey Nudge', 'Sponsor Brief', 'Apollo Sequence',
  'Week Note Done', 'Day Before Done', 'Brief Done', 'Survey Nudge Done', 'Updated By', 'Updated At', 'Survey Last Call Done'];
var AUTO_MODES_ = ['off', 'drafts', 'send'];
var APOLLO_STOPPED_COL_ = 'Apollo Stopped';
var AUTO_TEMPLATES_PROP_ = 'AUTOMATION_TEMPLATES';
var AUTO_PLACEHOLDER_RE_ = /\[[A-Z][A-Z0-9 _\-\/]{2,}\]/;

var AUTO_DEFAULT_TEMPLATES_ = {
  weekNote: {
    label: 'Week-out note',
    subject: 'Still on for {day}? {event_name}',
    body: 'Hi all,\n\nLooking forward to seeing you at {event_name} {when}{at_venue}.\n\n' +
      'If your plans have changed, no problem at all. Please use this link to release your seat so we can offer it to someone on the waitlist: {release_link}\n\n' +
      'Regards,\nStan'
  },
  dayBefore: {
    label: 'Day-before reminder',
    subject: 'Tomorrow: {event_name}',
    body: 'Hi all,\n\nA quick note ahead of tomorrow\'s {format}{at_venue}.\n\nWhen: {when_full}\n{where_line}{host_line}\n' +
      'If something has come up, you can release your seat here so someone on the waitlist can join: {release_link}\n\n' +
      'Looking forward to seeing you there.\n\nRegards,\nStan'
  },
  surveyNudge: {
    label: 'Survey nudge',
    subject: 'Two minutes on {event_name}?',
    body: 'Hi {first_name},\n\nThank you again for joining us at {event_name}. If you have two minutes, your feedback helps us shape the next one, and it is also where you can ask for an intro to anyone from the evening: {survey_link}\n\nRegards,\nStan'
  },
  surveyNudge2: {
    label: 'Survey last call',
    subject: 'Last call: {event_name} feedback',
    body: 'Hi {first_name},\n\nOne last note on {event_name}. The survey takes about 30 seconds, and it is the best way to tell us who you would like to meet next: {survey_link}\n\nIf you have already filled it in, thank you, and please ignore this.\n\nRegards,\nStan'
  }
};

// ───────────────────────── settings ─────────────────────────

function autoSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(AUTO_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(AUTO_SHEET_);
    sh.getRange(1, 1, 1, AUTO_HEADERS_.length).setValues([AUTO_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < AUTO_HEADERS_.length) {
    sh.getRange(1, 1, 1, AUTO_HEADERS_.length).setValues([AUTO_HEADERS_]).setFontWeight('bold');  // 11/7: Survey Last Call Done column
  }
  return sh;
}

function autoDefaults_() {
  return { reminders: 'drafts', surveyNudge: 'drafts', sponsorBrief: true, apolloSequence: '',
    weekNoteDone: '', dayBeforeDone: '', briefDone: '', surveyNudgeDone: '', surveyNudge2Done: '' };
}

/** { slug: settings } for every event with a row. */
function allAutoSettings_() {
  var sh = autoSheet_();
  var data = sh.getDataRange().getValues();
  var out = {};
  for (var i = 1; i < data.length; i++) {
    var r = data[i], slug = String(r[0] || '').trim();
    if (!slug) continue;
    var s = autoDefaults_();
    var mode = function (v, d) { v = String(v || '').trim().toLowerCase(); return AUTO_MODES_.indexOf(v) !== -1 ? v : d; };
    s.reminders = mode(r[1], 'drafts');
    s.surveyNudge = mode(r[2], 'drafts');
    s.sponsorBrief = String(r[3]).toLowerCase() !== 'off' && r[3] !== false;
    s.apolloSequence = String(r[4] || '').trim();
    s.weekNoteDone = String(r[5] || ''); s.dayBeforeDone = String(r[6] || '');
    s.briefDone = String(r[7] || ''); s.surveyNudgeDone = String(r[8] || ''); s.surveyNudge2Done = String(r[11] || '');
    s._row = i + 1;
    out[slug] = s;
  }
  return out;
}

function autoSettingsFor_(slug) {
  return allAutoSettings_()[slug] || autoDefaults_();
}

function writeAutoSettings_(slug, s) {
  var sh = autoSheet_();
  var row = s._row || (allAutoSettings_()[slug] || {})._row;
  var vals = [slug, s.reminders, s.surveyNudge, s.sponsorBrief ? 'on' : 'off', s.apolloSequence || '',
    s.weekNoteDone || '', s.dayBeforeDone || '', s.briefDone || '', s.surveyNudgeDone || '',
    reviewerDisplayName_(getReviewerEmail_()) || 'Event Dash', new Date(), s.surveyNudge2Done || ''];
  if (row) sh.getRange(row, 1, 1, vals.length).setValues([vals]);
  else sh.appendRow(vals);
}

function markAutoDone_(slug, field, note) {
  var s = autoSettingsFor_(slug);
  s[field] = note;
  writeAutoSettings_(slug, s);
}

// ───────────────────────── helpers ─────────────────────────

function autoDaysUntil_(ev) {
  var d = String(ev && ev.eventDate || '').substring(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  var t = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var u = function (s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); };
  return Math.round((u(d) - u(t)) / 86400000);
}

function autoIsVirtual_(ev) {
  var v = String(ev.venue || '').trim().toLowerCase();
  return /^(virtual|zoom|online|google meet)$/.test(v) || (isRoundtableType_(ev.eventType) && !v);
}

function autoVenueMissing_(ev) {
  if (autoIsVirtual_(ev)) return false;
  var v = String(ev.venue || '').trim();
  return !v || /^(tbd|tba|n\/a|-)$/i.test(v);
}

function autoTemplates_() {
  var saved = {};
  try { saved = JSON.parse(PropertiesService.getScriptProperties().getProperty(AUTO_TEMPLATES_PROP_) || '{}') || {}; } catch (e) {}
  var out = {};
  Object.keys(AUTO_DEFAULT_TEMPLATES_).forEach(function (k) {
    var d = AUTO_DEFAULT_TEMPLATES_[k], s = saved[k] || {};
    out[k] = { label: d.label, subject: s.subject || d.subject, body: s.body || d.body, source: s.subject ? 'your saved wording' : 'default wording' };
  });
  return out;
}

function autoVars_(ev) {
  var tz = Session.getScriptTimeZone();
  var d = new Date(String(ev.eventDate).substring(0, 10) + 'T12:00:00');
  var venue = autoIsVirtual_(ev) ? '' : String(ev.venue || '').trim();
  var time = ev.startTime ? formatTimeForDisplay_(ev.startTime) : '';
  var dayWord = isNaN(d) ? 'the event' : Utilities.formatDate(d, tz, 'EEEE');
  var dateWords = isNaN(d) ? '' : Utilities.formatDate(d, tz, 'EEEE, MMMM d');
  var host = String(ev.host || '').trim();
  var slug = checkinSlug_(ev.eventName);
  return {
    event_name: ev.externalEventName || ev.eventName,
    day: dayWord,
    when: isNaN(d) ? '' : 'on ' + dateWords + (time ? ' at ' + time : ''),
    when_full: dateWords + (time ? ', ' + time : ''),
    venue: venue,
    at_venue: venue ? ' at ' + venue : '',
    where_line: venue ? 'Where: ' + venue + (ev.city ? ', ' + ev.city : '') + '\n' : '',
    host_line: host ? 'Hosted by: ' + host + '\n' : '',
    format: postEventFormatWord_(ev.eventType),
    release_link: getWebAppUrl().split('?')[0] + '?view=release&event=' + slug,
    survey_link: postEventSurveyUrl_(ev),
    sponsors: postEventSponsorWords_(ev.sponsors)
  };
}

function autoFill_(text, vars) {
  return String(text || '').replace(/\{(\w+)\}/g, function (m, k) { return vars.hasOwnProperty(k) ? vars[k] : m; });
}

/** Approved guests' emails, minus Storm King and anyone who declined the calendar invite. */
function autoApprovedRecipients_(ev, R) {
  R = R || buildRecap_(checkinSlug_(ev.eventName));
  if (!R || !R.success) return { emails: [], skippedDeclined: 0 };
  var declined = {};
  try {
    var resp = calendarResponses_(ev) || {};
    Object.keys(resp).forEach(function (e) { if (resp[e] === 'declined') declined[e] = 1; });
  } catch (e) {}
  var domain = String(CONFIG.APPROVER_DOMAIN || 'stormkingconsulting.co').toLowerCase();
  var seen = {}, out = [], skipped = 0, excl = 0;
  [].concat(R.attendees || [], R.others || [], R.hostTeam || []).forEach(function (p) {
    var e = String(p.email || '').toLowerCase();
    if (!isValidEmail_(e) || seen[e]) return;
    seen[e] = 1;
    if (e.split('@')[1] === domain) return;
    if (declined[e]) { skipped++; return; }
    if (autoExcluded_(e)) { excl++; return; }
    out.push(e);
  });
  return { emails: out, skippedDeclined: skipped, skippedExcluded: excl };
}

/** The day-before copy: the event's reminder doc, else its generated reminder, else the default. */
function autoDayBeforeCopy_(ev, vars) {
  var content = {};
  try { content = getEventContent_(ev.eventName) || {}; } catch (e) {}
  var subject = '', body = '', source = '';
  if (content._reminderDocUrl) {
    try {
      var doc = readEmailDocContent_(content._reminderDocUrl);
      if (doc && doc.body) { subject = doc.subject || ''; body = doc.body; source = 'the event\'s Day-Before Reminder doc'; }
    } catch (e2) {}
  }
  if (!body && content.reminder && content.reminder.body) {
    subject = content.reminder.subject || ''; body = content.reminder.body; source = 'the generated reminder';
  }
  if (!body) {
    var t = autoTemplates_().dayBefore;
    return { subject: autoFill_(t.subject, vars), body: autoFill_(t.body, vars), source: t.source };
  }
  subject = subject || autoFill_(AUTO_DEFAULT_TEMPLATES_.dayBefore.subject, vars);
  if (body.indexOf(vars.release_link) === -1) {
    body += '\n\nIf something has come up, you can release your seat here so someone on the waitlist can join: ' + vars.release_link;
  }
  return { subject: subject, body: body, source: source };
}

/** Stan's rule: nobody on the Apollo Storm King Exclusion List gets an email from us. */
function autoExcluded_(email) {
  try {
    if (typeof apolloEmailStatus_ !== 'function' || !apolloKey_()) return false;
    var st = apolloEmailStatus_(String(email || '').toLowerCase());
    return !!(st && st.excluded);
  } catch (e) { return false; }
}

function autoFirstName_(name) {
  var f = String(name || '').trim().split(/\s+/)[0] || '';
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : '';
}

/**
 * Guests who came and haven't answered the post-event survey (11/7: "people who
 * didn't fill out the survey only"). A guest counts as answered when the survey
 * has their email, their full name, or their first and last name in any order or
 * case ("lopez, gina", "Gina M. Lopez"). No-shows, Storm King and anyone on the
 * Exclusion List are never included. Returns people with first names so each
 * email can be personal.
 */
function autoSurveyRecipients_(ev, R) {
  R = R || buildRecap_(checkinSlug_(ev.eventName));
  if (!R || !R.success || !R.attendanceRecorded) return { emails: [], people: [], recorded: false, answered: 0, excluded: 0 };
  var answeredEmails = {}, answeredNames = [], responses = 0;
  var clean = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); };
  try {
    var sheet = surveySheetFor_(ev);
    if (sheet && sheet.getLastRow() > 1) {
      var data = sheet.getDataRange().getValues();
      var h = data[0].map(function (x) { return String(x || '').trim().toLowerCase(); });
      var ei = -1, ni = -1, fi = -1, li = -1;
      h.forEach(function (x, i) {
        if (ei < 0 && x.indexOf('email') !== -1) ei = i;
        if (ni < 0 && (x === 'name' || x === 'full name' || x === 'your name')) ni = i;
        if (fi < 0 && /^first name/.test(x)) fi = i;
        if (li < 0 && /^last name/.test(x)) li = i;
      });
      for (var i = 1; i < data.length; i++) {
        responses++;
        if (ei >= 0) answeredEmails[String(data[i][ei] || '').trim().toLowerCase()] = 1;
        var nm = ni >= 0 ? data[i][ni] : (fi >= 0 ? data[i][fi] + ' ' + (li >= 0 ? data[i][li] : '') : '');
        if (clean(nm)) answeredNames.push(clean(nm).split(' '));
      }
    }
  } catch (e) {}
  var answeredByName = function (name) {
    var t = clean(name).split(' ').filter(Boolean);
    if (t.length < 2) return answeredNames.some(function (a) { return a.join(' ') === t.join(' '); });
    var first = t[0], last = t[t.length - 1];
    return answeredNames.some(function (a) { return a.indexOf(first) !== -1 && a.indexOf(last) !== -1; });
  };
  var domain = String(CONFIG.APPROVER_DOMAIN || 'stormkingconsulting.co').toLowerCase();
  var seen = {}, people = [], answered = 0, excluded = 0;
  [].concat(R.attendees || [], R.others || []).forEach(function (p) {
    var e = String(p.email || '').toLowerCase();
    if (!p.checked || !isValidEmail_(e) || seen[e] || e.split('@')[1] === domain) return;
    seen[e] = 1;
    if (answeredEmails[e] || answeredByName(p.name)) { answered++; return; }
    if (autoExcluded_(e)) { excluded++; return; }
    people.push({ email: e, first: autoFirstName_(p.name), name: p.name });
  });
  return { emails: people.map(function (x) { return x.email; }), people: people, recorded: true, answered: answered, excluded: excluded, responses: responses };
}

/** One email per guest ("Hi Gina,"), for Send automatically on the survey nudges. */
function autoDeliverPersonal_(subjectTpl, bodyTpl, vars, people) {
  var sender = CONFIG.CONFIRMATION_FROM_EMAIL, sent = 0;
  people.forEach(function (p) {
    var v = Object.assign({}, vars, { first_name: p.first || 'there' });
    var subj = autoFill_(subjectTpl, v), body = autoFill_(bodyTpl, v);
    var routed = testModeRoute_(p.email, subj);
    try { GmailApp.sendEmail(routed.to, routed.subject, body, { from: sender, name: 'Stan Rosenberg' }); sent++; }
    catch (e) { try { GmailApp.sendEmail(routed.to, routed.subject, body, { name: 'Stan Rosenberg' }); sent++; } catch (e2) { Logger.log('survey nudge to ' + p.email + ': ' + e2.message); } }
  });
  return sent;
}

/** Draft or send one email to stan@ with guests in BCC. */
function autoDeliver_(mode, subject, body, bcc, toList) {
  var sender = CONFIG.CONFIRMATION_FROM_EMAIL;
  var test = isTestMode_();
  var opts = { name: 'Stan Rosenberg' };
  if (bcc && bcc.length && !test) opts.bcc = bcc.join(',');
  var subj = test && bcc && bcc.length ? '[TEST, would BCC ' + bcc.length + '] ' + subject : subject;
  var real = toList && toList.length ? toList.join(',') : sender;
  if (toList && toList.length && !test) opts.cc = sender;  // 11/7: Stan still gets the sponsor guest brief
  var to = test ? testModeRoute_(real, subj).to : real;
  if (mode === 'send') {
    try { GmailApp.sendEmail(to, subj, body, Object.assign({ from: sender }, opts)); }
    catch (e) { GmailApp.sendEmail(to, subj, body, opts); }
  } else {
    try { GmailApp.createDraft(to, subj, body, Object.assign({ from: sender }, opts)); }
    catch (e2) { GmailApp.createDraft(to, subj, body, opts); }
  }
  return true;
}

function autoStamp_(mode, count) {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMM d h:mm a') + ' · ' + (mode === 'send' ? 'sent' : 'drafted') + ' · ' + count;
}

// ───────────────────────── the four emails ─────────────────────────

/** Build one email. kind: weekNote | dayBefore | brief | surveyNudge. */
function autoBuild_(ev, kind, R) {
  var vars = autoVars_(ev);
  var warnings = [];
  if (kind === 'brief') return autoBuildBrief_(ev, R);
  if (kind === 'surveyNudge' || kind === 'surveyNudge2') {
    var sr = autoSurveyRecipients_(ev, R);
    var st = autoTemplates_()[kind];
    if (!sr.recorded) warnings.push('Nobody is checked in yet, so there\'s no telling who came.');
    if (!vars.survey_link) warnings.push('This event has no post-event survey link.');
    if (sr.recorded) warnings.push(sr.answered + ' already answered' + (sr.excluded ? ', ' + sr.excluded + ' on the Exclusion List' : '') + ', so they\'re left out.');
    var v1 = Object.assign({}, vars, { first_name: 'all' });
    return { kind: kind, subject: autoFill_(st.subject, v1), body: autoFill_(st.body, v1), bcc: sr.emails, people: sr.people, template: st, vars: vars,
      source: st.source, warnings: warnings, hold: !sr.recorded || !vars.survey_link, info: true };
  }
  var rec = autoApprovedRecipients_(ev, R);
  if (rec.skippedExcluded) warnings.push(rec.skippedExcluded + ' on the Storm King Exclusion List left out.');
  if (rec.skippedDeclined) warnings.push(rec.skippedDeclined + ' guest' + (rec.skippedDeclined === 1 ? '' : 's') + ' who declined the calendar invite left out.');
  if (kind === 'weekNote') {
    var wt = autoTemplates_().weekNote;
    return { kind: kind, subject: autoFill_(wt.subject, vars), body: autoFill_(wt.body, vars), bcc: rec.emails, source: wt.source, warnings: warnings, hold: false };
  }
  var copy = autoDayBeforeCopy_(ev, vars);
  var hold = false;
  if (autoVenueMissing_(ev)) { warnings.push('No venue in the Dash yet, so the day-before reminder is on hold. Add the venue in Event Details.'); hold = true; }
  if (AUTO_PLACEHOLDER_RE_.test(copy.subject + ' ' + copy.body)) {
    warnings.push('The reminder copy still has a placeholder (' + (copy.subject + ' ' + copy.body).match(AUTO_PLACEHOLDER_RE_)[0] + '). Fill it in the reminder doc.');
    hold = true;
  }
  return { kind: kind, subject: copy.subject, body: copy.body, bcc: rec.emails, source: copy.source, warnings: warnings, hold: hold };
}

function autoBuildBrief_(ev, R) {
  R = R || buildRecap_(checkinSlug_(ev.eventName));
  var enrich = {};
  try { enrich = getEnrichmentData_(ev.eventName) || {}; } catch (e) {}
  var people = [].concat(R.attendees || [], R.others || []);
  var title = ev.externalEventName || ev.eventName;
  var lines = people.map(function (p) {
    var en = enrich[String(p.name || '').toLowerCase()] || {};
    return '- ' + [p.name, p.title, p.company].filter(Boolean).join(', ') + (en.linkedinUrl ? ' · ' + en.linkedinUrl : '');
  });
  var vars = autoVars_(ev);
  var body = 'Hi,\n\nHere is who is confirmed for ' + title + ' ' + vars.when + vars.at_venue + ' (' + people.length + ' guests' +
    (R.hostTeam && R.hostTeam.length ? ', plus ' + R.hostTeam.length + ' from the host and Storm King teams' : '') + '):\n\n' +
    (lines.join('\n') || '(No approved guests yet.)') + '\n\nThe list can still change a little before the day.\n\nRegards,\nStan';
  var to = [];  // 11/7: addressed to the sponsor contacts (Partner Hub, or their team at past events); still a draft
  try { if (typeof sponsorContacts_ === 'function') sponsorListFor_(ev).forEach(function (sp) { sponsorContacts_(sp).forEach(function (e) { if (to.indexOf(e) === -1) to.push(e); }); }); } catch (ce) {}
  return { kind: 'brief', subject: 'Guest list for ' + title, body: body, bcc: [], to: to, source: to.length ? 'approved guests, no emails · to ' + to.join(', ') + ', you in CC' : 'approved guests, no emails · to you (no sponsor contact saved; add one on their Partner Hub page)', count: people.length,
    warnings: people.length ? [] : ['No approved guests yet.'], hold: !people.length, alwaysDraft: true };
}

/** Make or send one email for one event. force skips the timing (Dash "do it now"). */
function autoRun_(ev, kind, mode) {
  var built = autoBuild_(ev, kind);
  if (built.hold) return { success: false, held: true, error: built.warnings.join(' ') };
  if (built.alwaysDraft) mode = 'drafts';
  // 11/7: without Apollo the Exclusion List can't be checked, so nothing guest-facing sends on its own; it waits in Drafts.
  if (mode === 'send' && kind !== 'brief' && !apolloKey_()) mode = 'drafts';
  if (kind !== 'brief' && !built.bcc.length) return { success: false, error: built.people ? 'Everyone who came has answered the survey.' : 'Nobody to send this to.' };
  if (built.people && mode === 'send') {
    var n = autoDeliverPersonal_(built.template.subject, built.template.body, built.vars, built.people);
    return { success: n > 0, mode: mode, count: n, label: AUTO_DEFAULT_TEMPLATES_[kind].label, error: n ? '' : 'No email went out.' };
  }
  autoDeliver_(mode, built.subject, built.body, built.bcc, built.to);
  var count = kind === 'brief' ? built.count : built.bcc.length;
  return { success: true, mode: mode, count: count, label: kind === 'brief' ? 'Sponsor guest brief' : AUTO_DEFAULT_TEMPLATES_[kind].label };
}

var AUTO_DONE_FIELD_ = { weekNote: 'weekNoteDone', dayBefore: 'dayBeforeDone', brief: 'briefDone', surveyNudge: 'surveyNudgeDone', surveyNudge2: 'surveyNudge2Done' };

// ───────────────────────── daily run ─────────────────────────

function runEventAutomation() {
  var settings = allAutoSettings_();
  var log = [];
  // 11/7: under-target alert 10 days out, name tags 2 days out, run sheet day-of, sponsor check-ins 30 days after (Workflow.gs).
  try { if (typeof runPreEventChecks_ === 'function' && !isTestMode_()) log = log.concat(runPreEventChecks_()); } catch (pe) { Logger.log('Pre-event checks: ' + pe.message); }
  // CV84: any upcoming event whose RSVP form never published (Workflow.gs).
  try { if (typeof runRsvpFormCheck_ === 'function' && !isTestMode_()) log = log.concat(runRsvpFormCheck_()); } catch (rf) { Logger.log('RSVP form check: ' + rf.message); }
  getEventsFromConfig_lite_().forEach(function (ev) {
    var days = autoDaysUntil_(ev);
    if (days === null || days > 7 || days < -9) return;
    var slug = checkinSlug_(ev.eventName);
    var s = settings[slug] || autoDefaults_();
    var title = ev.externalEventName || ev.eventName;
    var due = [];
    if (s.reminders !== 'off' && (days === 7 || days === 6) && !s.weekNoteDone) due.push(['weekNote', s.reminders]);
    if (s.reminders !== 'off' && days === 1 && !s.dayBeforeDone) due.push(['dayBefore', s.reminders]);
    if (s.sponsorBrief && cleanSponsors_(ev.sponsors) && (days === 2 || days === 1) && !s.briefDone) due.push(['brief', 'drafts']);
    if (s.surveyNudge !== 'off' && days <= -3 && days >= -5 && !s.surveyNudgeDone) due.push(['surveyNudge', s.surveyNudge]);
    // 11/7: a last call four days later, only to guests who still haven't answered.
    if (s.surveyNudge !== 'off' && days <= -7 && days >= -9 && s.surveyNudgeDone && !s.surveyNudge2Done) due.push(['surveyNudge2', s.surveyNudge]);
    due.forEach(function (d) {
      try {
        var r = autoRun_(ev, d[0], d[1]);
        var label = d[0] === 'brief' ? 'Sponsor guest brief' : AUTO_DEFAULT_TEMPLATES_[d[0]].label;
        if (r.success) {
          markAutoDone_(slug, AUTO_DONE_FIELD_[d[0]], autoStamp_(r.mode, r.count));
          try { slackEventNote_(ev, r.mode === 'send' ? label + ' sent to ' + r.count + ' guest' + (r.count === 1 ? '' : 's') + '.' : label + ' is in Gmail Drafts. Send it today.', 'reminders'); } catch (se) {}
          log.push(title + ': ' + label + ' ' + r.mode);
        } else if (r.held) {
          try { slackNow_('reminders', { text: '*' + title + '*: ' + label + ' is on hold. ' + r.error }, { ev: ev, line: label + ' is on hold. ' + r.error }); } catch (se2) {}
          try { sendStormKingEmail_(CONFIG.CONFIRMATION_FROM_EMAIL, 'On hold: ' + label + ' for ' + title, r.error + '\n\nFix it, then open the Dash → Event Setup → Before the event → Reminders & follow-ups → Do it now.\n\n' + getInternalBaseUrl() + '?view=dashboard'); } catch (me) {}
          log.push(title + ': ' + label + ' held');
        }
      } catch (e) { Logger.log('runEventAutomation ' + title + ' ' + d[0] + ': ' + e.message); }
    });
    if (s.apolloSequence && days >= 0) {
      try { var a = apolloSyncEvent_(ev, s.apolloSequence); if (a.stopped) log.push(title + ': ' + a.stopped + ' stopped in Apollo'); } catch (ae) { Logger.log('Apollo sync ' + title + ': ' + ae.message); }
    }
  });
  if (new Date().getDate() === 1) { try { log.push(cleanupOldEventProperties()); } catch (ce) {} }
  // Stan, 11/6: keep post-event surveys open to guests outside Storm King (SurveySharing.gs).
  try {
    var sv = sweepSurveySharing_(60, 30);
    if (sv.fixed.length || sv.problems.length) {
      log.push('Surveys: ' + sv.fixed.length + ' fixed, ' + sv.problems.length + ' need a look');
      // 11/11: only surveys for events within 14 days, and each problem once (SurveySharing.gs).
      (sv.problemEvents || []).forEach(function (pe) { try { slackEventNote_(pe.ev, 'Check the post-event survey: guests outside Storm King may not be able to open it.', 'survey'); } catch (se) {} });
    }
  } catch (sve) { Logger.log('Survey sharing sweep: ' + sve.message); }
  try { if (typeof flushSlackDigest_ === 'function' && !isTestMode_()) flushSlackDigest_(); } catch (de) { Logger.log('Slack digest: ' + de.message); }  // 11/7: one morning post (Digest.gs)
  return log.join('\n') || 'Nothing due today.';
}

/** Run once from the editor. Daily ~9am, replaces any earlier copy. */
function installEventAutomation() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runEventAutomation') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('runEventAutomation').timeBased().everyDays(1).atHour(9).create();
  autoSheet_();
  return 'Reminders, sponsor briefs, survey nudges and Apollo sync run ~9am ' + Session.getScriptTimeZone() + ' every day. Every event starts on Gmail drafts.';
}

// ───────────────────────── Apollo ─────────────────────────

function apolloFetch_(method, path, payload) {
  var res = UrlFetchApp.fetch('https://api.apollo.io/api/v1' + path, {
    method: method, contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'X-Api-Key': apolloKey_(), 'Cache-Control': 'no-cache' },
    payload: payload ? JSON.stringify(payload) : undefined
  });
  var code = res.getResponseCode(), data = {};
  try { data = JSON.parse(res.getContentText()); } catch (e) {}
  return { ok: code >= 200 && code < 300, code: code, data: data };
}

/** Sequence ID from an ID or a name typed in the settings. Cached 6 h. */
function apolloSequenceId_(nameOrId) {
  var v = String(nameOrId || '').trim();
  if (!v) return { id: '', error: 'No Apollo sequence set for this event.' };
  if (/^[0-9a-f]{24}$/i.test(v)) return { id: v, name: v };
  var cache = CacheService.getScriptCache(), key = 'apSeq_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, v.toLowerCase())).substring(0, 22);
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var r = apolloFetch_('post', '/emailer_campaigns/search', { q_name: v, per_page: 10 });
  if (!r.ok) return { id: '', error: 'Apollo didn\'t answer (' + r.code + ').' };
  var list = r.data.emailer_campaigns || [];
  var exact = list.filter(function (c) { return String(c.name || '').toLowerCase() === v.toLowerCase(); });
  var pick = exact[0] || (list.length === 1 ? list[0] : null);
  var out = pick ? { id: pick.id, name: pick.name } : { id: '', error: list.length ? list.length + ' Apollo sequences match "' + v + '". Paste the exact name or the sequence ID.' : 'No Apollo sequence called "' + v + '".' };
  if (out.id) cache.put(key, JSON.stringify(out), 21600);
  return out;
}

function apolloContactId_(email) {
  var r = apolloFetch_('post', '/contacts/search', { q_keywords: email, per_page: 5 });
  if (!r.ok) return null;
  var c = (r.data.contacts || []).filter(function (x) { return String(x.email || '').toLowerCase() === email; })[0];
  return c ? c.id : '';
}

/**
 * Stop approved guests in the event's Apollo invite sequence. onlyEmail limits
 * it to one guest (called right after an approval). Each row is stamped in an
 * "Apollo Stopped" column so nobody is looked up twice.
 */
function apolloSyncEvent_(ev, sequence, onlyEmail) {
  if (!apolloKey_()) return { stopped: 0, error: 'Apollo isn\'t connected yet (APOLLO_API_KEY).' };
  if (isTestMode_()) return { stopped: 0, error: 'Test copy: Apollo is left alone.' };
  // CV79: the setting can hold more than one sequence (the invite and its last call), comma-separated.
  var seqIds = [], seqErr = '';
  String(sequence || '').split(/\s*,\s*/).filter(Boolean).forEach(function (one) {
    var q = apolloSequenceId_(one);
    if (q.id) { if (seqIds.indexOf(q.id) === -1) seqIds.push(q.id); } else seqErr = seqErr || q.error;
  });
  if (!seqIds.length) return { stopped: 0, error: seqErr || 'No Apollo sequence set for this event.' };
  var seq = { id: seqIds[0] };
  var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return { stopped: 0 };
  var c = checkinCols_(data[0]);
  var st = statusColIndexFromHeaders_(data[0]);
  var hdr = data[0].map(function (x) { return String(x || '').trim(); });
  var stampIdx = hdr.indexOf(APOLLO_STOPPED_COL_);
  var only = onlyEmail ? String(onlyEmail).toLowerCase() : '';
  var todo = [];
  for (var i = 1; i < data.length && todo.length < 40; i++) {
    var e = c.email >= 0 ? String(data[i][c.email] || '').trim().toLowerCase() : '';
    if (!isValidEmail_(e) || (only && e !== only)) continue;
    if (e.split('@')[1] === String(CONFIG.APPROVER_DOMAIN || 'stormkingconsulting.co').toLowerCase()) continue;
    if (st >= 0 && !isAttendingStatus_(data[i][st])) continue;
    if (stampIdx >= 0 && String(data[i][stampIdx] || '').trim()) continue;
    todo.push({ row: i + 1, email: e });
  }
  if (!todo.length) return { stopped: 0 };
  var ids = [], notIn = [];
  todo.forEach(function (t) {
    var id = apolloContactId_(t.email);
    if (id === null) return;           // Apollo didn't answer; try next run
    if (id) { t.id = id; ids.push(id); } else { t.notIn = true; notIn.push(t); }
  });
  var stopped = 0, err = '';
  if (ids.length) {
    var r = apolloFetch_('post', '/emailer_campaigns/remove_or_stop_contact_ids', {
      emailer_campaign_ids: seqIds, contact_ids: ids, mode: 'stop', stop_reason: 'RSVP approved for this event (Event Dash)'
    });
    if (r.ok) stopped = ids.length; else err = 'Apollo said no (' + r.code + ').';
  }
  var col = findOrCreateResponseCol_(sheet, APOLLO_STOPPED_COL_);
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMM d h:mm a');
  todo.forEach(function (t) {
    if (t.id && stopped) sheet.getRange(t.row, col).setValue('Stopped ' + stamp);
    else if (t.notIn) sheet.getRange(t.row, col).setValue('Not in Apollo');
  });
  return { stopped: stopped, notInApollo: notIn.length, error: err, sequence: seq.name };
}

/** Every 10 minutes, from processApprovals. Cheap when nothing is new. */
function syncApolloForUpcoming_() {
  if (!apolloKey_() || isTestMode_()) return 0;
  var settings = allAutoSettings_();
  var stopped = 0;
  getEventsFromConfig_lite_().forEach(function (ev) {
    var s = settings[checkinSlug_(ev.eventName)];
    var days = autoDaysUntil_(ev);
    if (!s || !s.apolloSequence || days === null || days < 0 || !ev.responseSheetUrl) return;
    try { stopped += apolloSyncEvent_(ev, s.apolloSequence).stopped || 0; } catch (e) { Logger.log('Apollo sync ' + ev.eventName + ': ' + e.message); }
  });
  return stopped;
}

// ───────────────────────── Dash (staff) ─────────────────────────

function autoEventByRow_(eventRow) {
  var ev = checkinEventByRow_(Number(eventRow));
  if (!ev) throw new Error('Event not found.');
  return ev;
}

/** Event Setup panel: settings, what happens when, and any warnings. */
function getEventAutomation(eventRow) {
  requireStaff_();
  var ev = autoEventByRow_(eventRow);
  var slug = checkinSlug_(ev.eventName);
  var s = autoSettingsFor_(slug);
  var days = autoDaysUntil_(ev);
  var tz = Session.getScriptTimeZone();
  var on = function (offset) {
    var d = new Date(String(ev.eventDate).substring(0, 10) + 'T12:00:00');
    d.setDate(d.getDate() + offset);
    return Utilities.formatDate(d, tz, 'EEE MMM d');
  };
  var R = buildRecap_(slug);
  var build = function (kind) { try { return autoBuild_(ev, kind, R); } catch (e) { return { warnings: [e.message], bcc: [], hold: true }; } };
  var items = [
    { kind: 'weekNote', label: 'Week-out note', when: on(-7), done: s.weekNoteDone, mode: s.reminders, past: days !== null && days < 6 },
    { kind: 'brief', label: 'Sponsor guest brief (draft to you)', when: on(-2), done: s.briefDone, mode: s.sponsorBrief && cleanSponsors_(ev.sponsors) ? 'drafts' : 'off', past: days !== null && days < 1 },
    { kind: 'dayBefore', label: 'Day-before reminder', when: on(-1), done: s.dayBeforeDone, mode: s.reminders, past: days !== null && days < 1 },
    { kind: 'surveyNudge', label: 'Survey nudge', when: on(3), done: s.surveyNudgeDone, mode: s.surveyNudge, past: days !== null && days < -5 },
    { kind: 'surveyNudge2', label: 'Survey last call', when: on(7), done: s.surveyNudge2Done, mode: s.surveyNudge, past: days !== null && days < -9 }
  ].map(function (it) {
    var b = build(it.kind);
    it.count = it.kind === 'brief' ? (b.count || 0) : (b.bcc || []).length;
    it.warnings = b.warnings || [];
    it.hold = !!b.hold;
    it.source = b.source || '';
    return it;
  });
  return {
    success: true, settings: { reminders: s.reminders, surveyNudge: s.surveyNudge, sponsorBrief: s.sponsorBrief, apolloSequence: s.apolloSequence },
    items: items, apolloConnected: !!apolloKey_(), hasSponsor: !!cleanSponsors_(ev.sponsors), daysUntil: days,
    apolloNote: (function () { if (!s.apolloSequence || !apolloKey_()) return ''; var q = apolloSequenceId_(s.apolloSequence); return q.id ? 'Found in Apollo: ' + q.name : q.error; })(),
    installed: ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'runEventAutomation'; })
  };
}

function saveEventAutomation(eventRow, patch) {
  requireStaff_();
  var ev = autoEventByRow_(eventRow);
  var slug = checkinSlug_(ev.eventName);
  var s = autoSettingsFor_(slug);
  patch = patch || {};
  if (patch.reminders && AUTO_MODES_.indexOf(patch.reminders) !== -1) s.reminders = patch.reminders;
  if (patch.surveyNudge && AUTO_MODES_.indexOf(patch.surveyNudge) !== -1) s.surveyNudge = patch.surveyNudge;
  if (patch.hasOwnProperty('sponsorBrief')) s.sponsorBrief = !!patch.sponsorBrief;
  var seqNote = '';
  if (patch.hasOwnProperty('apolloSequence')) {
    s.apolloSequence = String(patch.apolloSequence || '').trim().substring(0, 200);
    if (s.apolloSequence && apolloKey_()) {
      var seq = apolloSequenceId_(s.apolloSequence);
      seqNote = seq.id ? 'Found in Apollo: ' + seq.name : seq.error;
    }
  }
  writeAutoSettings_(slug, s);
  return { success: true, apolloNote: seqNote };
}

/** Preview one email exactly as it would go out. */
function previewEventAutomation(eventRow, kind) {
  requireStaff_();
  var ev = autoEventByRow_(eventRow);
  if (!AUTO_DONE_FIELD_[kind]) return { success: false, error: 'Unknown email.' };
  var b = autoBuild_(ev, kind);
  return { success: true, subject: b.subject, body: b.body, count: kind === 'brief' ? b.count : b.bcc.length, source: b.source, warnings: b.warnings, hold: b.hold,
    editable: kind === 'weekNote' || kind === 'surveyNudge' || kind === 'surveyNudge2' };
}

/** "Do it now" from the Dash. Uses the event's mode; Off makes a draft. */
function runEventAutomationNow(eventRow, kind) {
  requireStaff_();
  var ev = autoEventByRow_(eventRow);
  if (!AUTO_DONE_FIELD_[kind]) return { success: false, error: 'Unknown email.' };
  var slug = checkinSlug_(ev.eventName);
  var s = autoSettingsFor_(slug);
  var mode = (kind === 'surveyNudge' || kind === 'surveyNudge2') ? s.surveyNudge : (kind === 'brief' ? 'drafts' : s.reminders);
  if (mode === 'off') mode = 'drafts';
  var r = autoRun_(ev, kind, mode);
  if (r.success) markAutoDone_(slug, AUTO_DONE_FIELD_[kind], autoStamp_(r.mode, r.count));
  return r;
}

function saveAutomationTemplate(kind, subject, body) {
  requireStaff_();
  if (kind !== 'weekNote' && kind !== 'surveyNudge' && kind !== 'surveyNudge2' && kind !== 'dayBefore') return { success: false, error: 'Unknown email.' };
  var props = PropertiesService.getScriptProperties();
  var saved = {};
  try { saved = JSON.parse(props.getProperty(AUTO_TEMPLATES_PROP_) || '{}') || {}; } catch (e) {}
  saved[kind] = { subject: String(subject || '').substring(0, 250), body: String(body || '').substring(0, 8000) };
  props.setProperty(AUTO_TEMPLATES_PROP_, JSON.stringify(saved));
  return { success: true };
}

function syncApolloNow(eventRow) {
  requireStaff_();
  var ev = autoEventByRow_(eventRow);
  var s = autoSettingsFor_(checkinSlug_(ev.eventName));
  if (!s.apolloSequence) return { success: false, error: 'Add the event\'s Apollo invite sequence first.' };
  var r = apolloSyncEvent_(ev, s.apolloSequence);
  return { success: !r.error, stopped: r.stopped, notInApollo: r.notInApollo || 0, error: r.error, sequence: r.sequence };
}

// ───────────────────────── housekeeping ─────────────────────────

/**
 * Deletes per-event Script Properties that are only needed around an event
 * (door keys, morning-after and drafted stamps, new-member stamps) once the
 * event is more than 180 days old. Partner links, checklists and referral
 * links are kept. Runs on the 1st of each month from runEventAutomation.
 */
function cleanupOldEventProperties() {
  var props = PropertiesService.getScriptProperties();
  var all = props.getProperties();
  var cutoff = Utilities.formatDate(new Date(Date.now() - 180 * 86400000), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var oldSlugs = getEventsFromConfig_lite_().filter(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    return d && d < cutoff;
  }).map(function (ev) { return checkinSlug_(ev.eventName); }).sort(function (a, b) { return b.length - a.length; });
  var prefixes = [CHECKIN_PROP_PREFIX, 'MORNING_AFTER_', 'POSTEVENT_DRAFTED_', 'NEWMEMBERS_DONE_'];
  var removed = 0;
  Object.keys(all).forEach(function (k) {
    prefixes.forEach(function (p) {
      if (k.indexOf(p) !== 0) return;
      var rest = k.substring(p.length);
      var hit = oldSlugs.some(function (s) { return rest === s || rest.indexOf(s + '_') === 0; });
      if (hit) { props.deleteProperty(k); removed++; }
    });
  });
  return 'Old event properties removed: ' + removed + '. Total now: ' + Object.keys(props.getProperties()).length + '.';
}
