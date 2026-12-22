/**
 * PostEventEmail.gs · CODE_VERSION 78 · Post-event emails as Gmail drafts.
 *
 * NEVER SENDS. Everything here makes drafts (GmailApp.createDraft) or returns
 * text for the recap page. There is no send call in this file, on purpose
 * (Stan, 10/29: "These should never auto send but rather go in my drafts folder").
 *
 * TEMPLATES follow the copy in Asana:
 *   Thank-you, dinner-style events: Kristen's "Thank you for coming emails"
 *     task (10/20 and 10/28 versions) and Stan's "10/28 Recap/Thank You Email".
 *   Thank-you, roundtables: the 11/4 version in the same Kristen task.
 *   Missed you: the "Missed You Sequence" tasks in the 10/28 and 11/5 event
 *     projects are still blank, so this one is written in the same voice and
 *     marked as new. Replace it from the recap page once there's an approved version.
 * Saved edits on the recap page ("Save as the default") replace these for every
 * later event (Script Property POST_EVENT_TEMPLATES).
 *
 * Placeholders: {{when}} last night / yesterday / on Tuesday, {{at_venue}}
 * " at Elephante" (blank for virtual), {{venue}}, {{sponsors}} "Opensend and
 * InterMedia", {{survey_link}} the event's post-event survey, {{event_name}},
 * {{format}} dinner / roundtable / breakfast..., {{intro_link}} the "Open to an
 * intro?" page (SponsorIntros.gs). A line with {{sponsors}} is
 * dropped when the event has no sponsor. A missing survey link is left as
 * [SURVEY LINK] so it's obvious in the draft.
 *
 * WHOSE DRAFTS FOLDER: Apps Script can only make drafts in the Gmail of the
 * account the Dash runs as ("Execute as" on the deployment). When that isn't
 * Stan's account, the recap says so and offers copy buttons instead, so the
 * draft can be pasted into his own Gmail.
 *
 * Needs door check-in (or "Fix attendance" on the recap) first: without it
 * there's no telling who came, so it refuses rather than thank a no-show.
 */

var POST_EVENT_TEMPLATES_PROP_ = 'POST_EVENT_TEMPLATES';

var POST_EVENT_DEFAULT_TEMPLATES_ = {
  thankYouDinner: {
    label: 'Thank-you',
    source: 'Asana: "Thank you for coming emails" (10/28 version)',
    subject: 'Great to have you at the table {{when}}',
    body: [
      'Hi everyone,',
      '',
      'Thank you for joining us {{when}}{{at_venue}}. The conversation ran long in the best way, and that\'s a credit to the people in the room.',
      '',
      'Thanks to {{sponsors}} for co-hosting and making the evening possible.',
      '',
      'If you have two minutes, we\'d love your honest feedback. It helps us make the next {{format}} better for everyone.',
      '',
      '{{survey_link}}',
      '',
      'Hope to see you at the next one.'
    ].join('\n')
  },
  thankYouRoundtable: {
    label: 'Thank-you',
    source: 'Asana: "Thank you for coming emails" (11/4 version)',
    subject: 'Thanks for joining {{when}}',
    body: [
      'Hi everyone,',
      '',
      'Thanks for making time {{when}}. It was a good hour and we appreciated you bringing real perspective to the room.',
      '',
      'We\'d love to hear what you thought. Takes about 30 seconds:',
      '',
      '{{survey_link}}',
      '',
      'A note of thanks to {{sponsors}} for co-hosting.',
      '',
      'We\'ll be in touch on upcoming sessions. Hope to have you at the table again soon.'
    ].join('\n')
  },
  missedYou: {
    label: 'Sorry we missed you',
    source: 'New: the Asana "Missed You Sequence" tasks are blank',
    subject: 'Sorry we missed you {{when}}',
    body: [
      'Hi everyone,',
      '',
      'We missed you{{at_venue}} {{when}}. No worries at all, we know things come up.',
      '',
      'It was a great group, and we\'d love to have you at the table next time. We\'ll make sure you hear about the next one first.',
      '',
      'In the meantime, if you\'d be open to a quick introduction to {{sponsors}}, who hosted with us, you can let us know here: {{intro_link}}',
      '',
      'If there\'s anyone else from the room you\'d like to meet, just reply and we\'ll make it happen.',
      '',
      'Hope to see you soon.'
    ].join('\n')
  }
};

function postEventTemplates_() {
  var saved = {};
  try { saved = JSON.parse(PropertiesService.getScriptProperties().getProperty(POST_EVENT_TEMPLATES_PROP_) || '{}') || {}; } catch (e) {}
  var out = {};
  Object.keys(POST_EVENT_DEFAULT_TEMPLATES_).forEach(function (k) {
    var d = POST_EVENT_DEFAULT_TEMPLATES_[k], s = saved[k];
    out[k] = s && s.subject && s.body
      ? { label: d.label, source: 'Saved from the recap page' + (s.by ? ' by ' + s.by : ''), subject: s.subject, body: s.body }
      : { label: d.label, source: d.source, subject: d.subject, body: d.body };
  });
  return out;
}

function isRoundtableType_(type) {
  return /roundtable|virtual|webinar/i.test(String(type || ''));
}

/** "dinner", "roundtable", "breakfast"... for "the next {{format}}". */
function postEventFormatWord_(type) {
  var t = String(type || '').toLowerCase();
  var words = ['roundtable', 'dinner', 'breakfast', 'brunch', 'lunch', 'happy hour', 'experience'];
  for (var i = 0; i < words.length; i++) if (t.indexOf(words[i]) !== -1) return words[i];
  return 'event';
}

/** last night / yesterday / on Tuesday / on October 28, relative to today. */
function postEventWhen_(ev) {
  var d = ev && ev.eventDate ? new Date(String(ev.eventDate).substring(0, 10) + 'T12:00:00') : null;
  if (!d || isNaN(d)) return 'recently';
  var today = new Date(); today.setHours(12, 0, 0, 0);
  var days = Math.round((today.getTime() - d.getTime()) / 86400000);
  var tz = Session.getScriptTimeZone();
  if (days === 1) return isRoundtableType_(ev.eventType) ? 'yesterday' : 'last night';
  if (days === 0) return 'today';
  if (days > 1 && days < 6) return 'on ' + Utilities.formatDate(d, tz, 'EEEE');
  return 'on ' + Utilities.formatDate(d, tz, 'MMMM d');
}

/** "Opensend and InterMedia", "A, B and C". */
function postEventSponsorWords_(sponsors) {
  var list = String(cleanSponsors_(sponsors) || '').split(/\s*(?:,|&|\+|\band\b)\s*/i)
    .map(function (s) { return s.trim(); }).filter(function (s) { return s; });
  if (list.length <= 1) return list[0] || '';
  return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
}

/** The event's own post-event survey: the Google Form made by the Dash, else the branded survey page. */
function postEventSurveyUrl_(ev) {
  try {
    var content = getEventContent_(ev.eventName) || {};
    if (content._postSurveyUrl) return content._postSurveyUrl;
  } catch (e) {}
  return (ev && ev.rsvpToken && ev.row) ? (getWebAppUrl().split('?')[0] + '?view=postevent&event=' + ev.row + '&token=' + ev.rsvpToken) : '';
}

function fillPostEventTemplate_(text, vars) {
  var lines = String(text || '').split('\n').filter(function (line) {
    return !(line.indexOf('{{sponsors}}') !== -1 && !vars.sponsors);  // no sponsor: drop the thank-the-sponsor line
  });
  var out = lines.join('\n').replace(/\{\{(\w+)\}\}/g, function (m, k) {
    if (k === 'survey_link') return vars.survey_link || '[SURVEY LINK]';
    return vars[k] !== undefined ? vars[k] : m;
  });
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

/** Recap page preview: the filled-in emails and how many guests each goes to (no addresses). Staff only. */
function getPostEventEmails(eventId) {
  requireStaff_();
  var info = postEventEmailInfo_(eventId);
  if (info.success) info.emails.forEach(function (e) { delete e.bcc; });
  return info;
}

/** Staff, on demand: the BCC list for one email, for pasting into Gmail by hand. */
function getPostEventBcc(eventId, key) {
  requireStaff_();
  var info = postEventEmailInfo_(eventId);
  if (!info.success) return info;
  var m = info.emails.filter(function (e) { return e.key === key; })[0];
  return m ? { success: true, bcc: m.bcc.join(', '), count: m.count } : { success: false, error: 'Unknown email.' };
}

function postEventEmailInfo_(eventId) {
  var R = buildRecap_(eventId);
  if (!R || !R.success) return { success: false, error: 'Event not found.' };
  var ev = getEventByIdLite_(eventId);
  var venue = String(ev.venue || '').trim();
  var virtual = !venue || /^(virtual|tbd|zoom|online)$/i.test(venue);
  var vars = {
    when: postEventWhen_(ev),
    venue: virtual ? '' : venue,
    at_venue: virtual ? '' : ' at ' + venue,
    sponsors: postEventSponsorWords_(ev.sponsors),
    survey_link: postEventSurveyUrl_(ev),
    intro_link: introLinkFor_(ev),
    event_name: R.event.title,
    format: postEventFormatWord_(ev.eventType)
  };
  var emailsOf = function (list) {
    var seen = {}, out = [];
    (list || []).forEach(function (p) { var e = String(p.email || '').toLowerCase(); if (isValidEmail_(e) && !seen[e]) { seen[e] = 1; out.push(e); } });
    return out;
  };
  var tpl = postEventTemplates_();
  var thanksKey = isRoundtableType_(ev.eventType) ? 'thankYouRoundtable' : 'thankYouDinner';
  var mailbox = '';
  try { mailbox = Session.getEffectiveUser().getEmail() || ''; } catch (e) {}
  var make = function (key, recipients) {
    var t = tpl[key];
    return { key: key, label: t.label, source: t.source, subject: fillPostEventTemplate_(t.subject, vars), body: fillPostEventTemplate_(t.body, vars),
      template: { subject: t.subject, body: t.body }, bcc: recipients, count: recipients.length };
  };
  return {
    success: true,
    attendanceRecorded: R.attendanceRecorded,
    surveyLink: vars.survey_link,
    mailbox: mailbox,
    mailboxIsStan: mailbox.toLowerCase() === String(CONFIG.CONFIRMATION_FROM_EMAIL).toLowerCase(),
    emails: R.attendanceRecorded
      ? [make(thanksKey, emailsOf([].concat(R.attendees, R.others))), make('missedYou', emailsOf(R.noShows))]
      : []
  };
}

/**
 * Staff: make ONE Gmail draft from the (possibly edited) preview. Never sends.
 * draft = { key, subject, body }. Recipients are recomputed here, not taken from the page.
 */
function createPostEventDraft(eventId, draft) {
  requireStaff_();
  return makePostEventDraft_(eventId, draft);
}

function makePostEventDraft_(eventId, draft) {
  draft = draft || {};
  var info = postEventEmailInfo_(eventId);
  if (!info.success) return info;
  if (!info.attendanceRecorded) return { success: false, error: 'Nobody is checked in for this event, so there\'s no telling who came. Use "Fix attendance" first.' };
  var match = info.emails.filter(function (e) { return e.key === draft.key; })[0];
  if (!match) return { success: false, error: 'Unknown email.' };
  if (!match.count) return { success: false, error: 'No guest emails for this one.' };
  var subject = String(draft.subject || match.subject).trim().substring(0, 250);
  var body = String(draft.body || match.body).trim().substring(0, 20000);
  var sender = CONFIG.CONFIRMATION_FROM_EMAIL;
  var test = isTestMode_();
  var opts = { name: 'Stan Rosenberg' };
  if (!test) opts.bcc = match.bcc.join(',');
  var subj = test ? '[TEST, would BCC ' + match.count + '] ' + subject : subject;
  // DRAFT ONLY. To: the sender, guests in BCC so nobody sees the list.
  try { GmailApp.createDraft(sender, subj, body, Object.assign({ from: sender }, opts)); }
  catch (e) { GmailApp.createDraft(sender, subj, body, opts); }  // no "send as" alias in this mailbox
  try { PropertiesService.getScriptProperties().setProperty('POSTEVENT_DRAFTED_' + eventId + '_' + match.key, new Date().toISOString()); } catch (pe) {}  // CV78 checklist
  return { success: true, label: match.label, count: match.count, mailbox: info.mailbox || sender };
}

/** Staff: save the edited wording as the default for every later event. */
function savePostEventTemplate(key, subject, body) {
  requireStaff_();
  if (!POST_EVENT_DEFAULT_TEMPLATES_[key]) return { success: false, error: 'Unknown template.' };
  subject = String(subject || '').trim(); body = String(body || '').trim();
  if (!subject || body.length < 40) return { success: false, error: 'That looks too short to save as the template.' };
  var props = PropertiesService.getScriptProperties();
  var saved = {};
  try { saved = JSON.parse(props.getProperty(POST_EVENT_TEMPLATES_PROP_) || '{}') || {}; } catch (e) {}
  saved[key] = { subject: subject, body: body, by: reviewerDisplayName_(getReviewerEmail_()), at: new Date().toISOString() };
  props.setProperty(POST_EVENT_TEMPLATES_PROP_, JSON.stringify(saved));
  return { success: true };
}

/** Staff: back to the Asana wording. */
function resetPostEventTemplate(key) {
  requireStaff_();
  var props = PropertiesService.getScriptProperties();
  var saved = {};
  try { saved = JSON.parse(props.getProperty(POST_EVENT_TEMPLATES_PROP_) || '{}') || {}; } catch (e) {}
  delete saved[key];
  props.setProperty(POST_EVENT_TEMPLATES_PROP_, JSON.stringify(saved));
  return { success: true };
}

// ───────────── CV78: the morning after (Stan, 10/29: missed-you goes out the day after) ─────────────

/**
 * Trigger target, daily ~8am. For each event that happened 1 to 3 days ago and
 * hasn't been handled yet:
 *   - door check-in used: makes the thank-you and the sorry-we-missed-you Gmail
 *     drafts (never sent), makes Sarah's new-member tasks when Apollo is
 *     connected (NewMembers.gs), and posts one Slack note saying the drafts are
 *     ready to review and send that morning.
 *   - nobody checked in: posts a Slack reminder to fix attendance on the recap
 *     and tries again the next morning (up to 3 days after the event).
 * Script Property MORNING_AFTER_{slug} records that an event was handled.
 * AUTO_POST_EVENT_DRAFTS = 'missedYou' drafts only the missed-you email;
 * 'off' turns the drafts off. Default: both.
 */
function runMorningAfter() {
  var props = PropertiesService.getScriptProperties();
  var tz = Session.getScriptTimeZone();
  var day = function (n) { return Utilities.formatDate(new Date(Date.now() - n * 86400000), tz, 'yyyy-MM-dd'); };
  var oldest = day(3), newest = day(1);
  var mode = String(props.getProperty('AUTO_POST_EVENT_DRAFTS') || 'both').toLowerCase();
  var log = [];
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < oldest || d > newest) return;
    var slug = checkinSlug_(ev.eventName);
    if (props.getProperty('MORNING_AFTER_' + slug)) return;
    var title = ev.externalEventName || ev.eventName;
    try {
      var info = postEventEmailInfo_(slug);
      if (!info.success) return;
      if (!info.attendanceRecorded) {
        if (d === oldest) props.setProperty('MORNING_AFTER_' + slug, 'gave up: no check-in');
        try { slackNow_('attendance', { text: '*' + title + '*: mark who came on the <' + recapUrlFor_(ev) + '|recap> so the thank-you emails can be drafted.' }, { ev: ev, line: 'Mark who came on the <' + recapUrlFor_(ev) + '|recap> so the thank-you emails can be drafted.' }); } catch (se) {}
        log.push(title + ': waiting for attendance');
        return;
      }
      var made = [];
      if (mode !== 'off') {
        info.emails.forEach(function (m) {
          if (!m.count) return;
          if (mode === 'missedyou' && m.key !== 'missedYou') return;
          if (props.getProperty('POSTEVENT_DRAFTED_' + slug + '_' + m.key)) return;  // e.g. a roundtable thank-you already made right after
          var r = makePostEventDraft_(slug, { key: m.key });
          if (r.success) made.push(m.label + ' (' + m.count + ')');
        });
      }
      var members = { made: 0 };
      try { members = makeNewMemberTasks_(slug, true); } catch (me) { Logger.log('New member tasks: ' + me.message); }
      props.setProperty('MORNING_AFTER_' + slug, new Date().toISOString());
      try {
        if (made.length) slackEventNote_(ev, 'Thank-you and missed-you emails are in Gmail Drafts. Send them this morning.', 'emails');
        if (members.added) slackEventNote_(ev, members.added + ' new member' + (members.added === 1 ? '' : 's') + ' added to Apollo. Sarah has one task to send the welcome details.', 'members');
        if (members.made) slackEventNote_(ev, members.made + ' guest' + (members.made === 1 ? '' : 's') + ' sent to Sarah to add or check.', 'members');
      } catch (se2) {}
      log.push(title + ': ' + made.length + ' drafts, ' + members.made + ' new member tasks');
    } catch (e) { Logger.log('runMorningAfter ' + title + ': ' + e.message); }
  });
  return log.join('\n') || 'Nothing to do.';
}

// ───────────── Roundtable thank-yous right after (Stan, 11/6) ─────────────

var RT_TZ_ = { ET: 'America/New_York', EST: 'America/New_York', EDT: 'America/New_York', CT: 'America/Chicago', CST: 'America/Chicago',
  MT: 'America/Denver', PT: 'America/Los_Angeles', PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles' };

/** When the event ends, as a Date, or null. Uses the event's timezone (Config col X). */
function eventEndsAt_(ev) {
  var d = String(ev.eventDate || '').substring(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    var parsed = ev.eventDate ? new Date(ev.eventDate) : null;
    if (!parsed || isNaN(parsed)) return null;
    d = Utilities.formatDate(parsed, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var t = ev.endTime || ev.startTime;
  if (!t) return null;
  var hm = t instanceof Date ? Utilities.formatDate(t, Session.getScriptTimeZone(), 'HH:mm') : String(t).trim();
  var m = hm.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  var tz = RT_TZ_[String(ev.timezone || '').trim().toUpperCase()] || Session.getScriptTimeZone();
  var at = Utilities.parseDate(d + ' ' + (m[1].length === 1 ? '0' : '') + m[1] + ':' + m[2], tz, 'yyyy-MM-dd HH:mm');
  if (!ev.endTime) at = new Date(at.getTime() + 60 * 60000);  // no end time: assume an hour
  return at;
}

/**
 * Every 15 minutes (installRoundtableWrapUp). For a roundtable that ended in
 * the last 6 hours, makes the thank-you as a Gmail draft as soon as attendance
 * is in, instead of waiting for the next morning. Same rule as every post-event
 * email: a draft, never sent. The missed-you email still waits for the morning
 * after, as agreed. If nobody is marked as attended yet, one Slack nudge asks
 * whoever ran it to mark who came; the run keeps checking until the morning-after
 * job takes over.
 */
function runRoundtableWrapUp() {
  var props = PropertiesService.getScriptProperties();
  var cache = CacheService.getScriptCache();
  var now = Date.now(), log = [];
  getEventsFromConfig_lite_().forEach(function (ev) {
    if (!isRoundtableType_(ev.eventType)) return;
    var end = eventEndsAt_(ev);
    if (!end) return;
    var since = now - end.getTime();
    if (since < 10 * 60000 || since > 6 * 3600000) return;   // from 10 minutes after the end, for 6 hours
    var slug = checkinSlug_(ev.eventName);
    if (props.getProperty('POSTEVENT_DRAFTED_' + slug + '_thankYouRoundtable') || props.getProperty('MORNING_AFTER_' + slug)) return;
    var title = ev.externalEventName || ev.eventName;
    try {
      var info = postEventEmailInfo_(slug);
      if (!info.success) return;
      if (!info.attendanceRecorded) {
        if (!cache.get('rtWrapNudge_' + slug)) {
          cache.put('rtWrapNudge_' + slug, '1', 21600);
          try { slackNow_('roundtable', { text: '*' + title + '* just wrapped. Mark who joined on the <' + recapUrlFor_(ev) + '|recap> and the thank-you draft follows.' }, { ev: ev, line: 'Just wrapped. Mark who joined on the <' + recapUrlFor_(ev) + '|recap>.' }); } catch (se) {}
        }
        log.push(title + ': waiting for attendance');
        return;
      }
      var r = makePostEventDraft_(slug, { key: 'thankYouRoundtable' });
      if (r.success) {
        try { slackNow_('roundtable', { text: '*' + title + '*: the thank-you email is in Gmail Drafts. Send it while the hour is fresh.' }, { ev: ev, line: 'The thank-you email is in Gmail Drafts.' }); } catch (se2) {}
        log.push(title + ': thank-you drafted');
      }
    } catch (e) { Logger.log('runRoundtableWrapUp ' + title + ': ' + e.message); }
  });
  return log.join('\n') || 'No roundtable just ended.';
}

/** Run once from the editor. Every 15 minutes, replaces any earlier copy. */
function installRoundtableWrapUp() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runRoundtableWrapUp') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('runRoundtableWrapUp').timeBased().everyMinutes(15).create();
  return 'Roundtable thank-you drafts are made within 15 minutes of a roundtable ending (once attendance is marked).';
}

/** Run once from the editor. Daily ~8am, replaces any earlier copy. */
function installMorningAfter() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runMorningAfter') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('runMorningAfter').timeBased().everyDays(1).atHour(8).create();
  return 'Morning-after drafts scheduled for ~8am ' + Session.getScriptTimeZone() + ' every day.';
}
