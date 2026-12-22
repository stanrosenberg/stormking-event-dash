/**
 * AsanaTasks.gs · CODE_VERSION 78 · Follow-up requests become Asana tasks for Stan
 * (Stan, 10/29: "if someone says they want an event follow up, can it add an
 * asana task for me").
 *
 * Three ways someone asks for a follow-up, each makes one task, once:
 *   1. A partner ticks "Want help following up? Yes" on their follow-up link
 *      (PartnerRecap.gs). Also posts to Slack, as before.
 *   2. A guest answers "Yes" to the post-event survey's introduction question
 *      ("Would you be open to an introduction to ..."), or names someone in the
 *      "industry friends you would like to refer" question. Checked hourly by
 *      sweepEventFollowUps for events in the last 3 weeks; a "Follow-up Task"
 *      column on the survey's response sheet records what's been done.
 *   3. Staff tap "Send to Asana" on a Follow-up or Intro request note on the recap.
 *
 * The task goes to Stan's "Stan Task List" project, Events section, due in two
 * working days, with the event, the person, the request and the recap link.
 * When the event has its own Asana project (named with the event date, like
 * "10/28/26 Opensend IM Dinner"), the task is added there too.
 *
 * SETUP (once): Stan makes an Asana personal access token (Asana → profile
 * photo → Settings → Apps → Developer apps → Create new token) and saves it in
 * Project Settings → Script Properties as ASANA_ACCESS_TOKEN. Then run
 * installFollowUpSweep. Until the token is there, nothing is sent to Asana and
 * the recap shows the requests as "Not sent to Asana yet".
 * Optional overrides: ASANA_ASSIGNEE (user gid or email), ASANA_PROJECT,
 * ASANA_SECTION. In a test copy (TEST_MODE) nothing is sent to Asana.
 */

var ASANA_DEFAULTS_ = {
  workspace: '1209617060387149',    // stormkingconsulting.co
  assignee: '1209628426313202',     // Stan Rosenberg
  project: '1209672753047796',      // Stan Task List
  section: '1209672753047822',      // Stan Task List → Events
  categoryField: '1209895517054505',   // Task Category
  categoryFollowUp: '1209895517054507' // → Follow-Up
};
var FOLLOWUP_TASK_COL = 'Follow-up Task';

function asanaToken_() {
  return String(PropertiesService.getScriptProperties().getProperty('ASANA_ACCESS_TOKEN') || '').trim();
}

function asanaFetch_(method, path, payload) {
  var opts = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + asanaToken_(), Accept: 'application/json' } };
  if (payload) { opts.contentType = 'application/json'; opts.payload = JSON.stringify({ data: payload }); }
  var res = UrlFetchApp.fetch('https://app.asana.com/api/1.0' + path, opts);
  var code = res.getResponseCode(), body = {};
  try { body = JSON.parse(res.getContentText() || '{}'); } catch (e) {}
  return { ok: code >= 200 && code < 300, code: code, data: body.data, errors: body.errors };
}

/** Two working days from today, yyyy-MM-dd. */
function asanaDueOn_() {
  var d = new Date(), added = 0;
  while (added < 2) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) added++; }
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/**
 * The event's own Asana project (cached 6 h). 11/7: the date can sit anywhere in
 * the name ("Right Side Up Roundtable 7/18", "10/28/26 Opensend IM Dinner"); a
 * project made more than ~5 months before the event, or archived, is last year's;
 * if several are left, the one naming a sponsor wins.
 */
function asanaEventProject_(ev) {
  if (!ev || !ev.eventDate) return '';
  var p = String(ev.eventDate).substring(0, 10).split('-');
  var md = parseInt(p[1], 10) + '/' + parseInt(p[2], 10);
  var key = 'asanaProj2_' + p.join('_');
  var cache = CacheService.getScriptCache();
  var hit = cache.get(key);
  if (hit !== null) return hit;
  var found = '';
  try {
    var r = asanaFetch_('get', '/workspaces/' + ASANA_DEFAULTS_.workspace + '/typeahead?resource_type=project&count=20&opt_fields=name,created_at,archived&query=' + encodeURIComponent(md));
    var evTime = Date.UTC(+p[0], +p[1] - 1, +p[2]);
    var re = new RegExp('(^|[^\\d/])' + md.replace('/', '\\/') + '(\\/(' + p[0] + '|' + p[0].substring(2) + '))?(?![\\d/])');
    var hits = (r.data || []).filter(function (x) {
      if (x.archived || !re.test(x.name || '') || /\[template\]/i.test(x.name || '')) return false;
      var made = x.created_at ? Date.parse(x.created_at) : evTime;
      return made <= evTime + 86400000 && evTime - made < 160 * 86400000;
    });
    if (hits.length > 1) {
      var sp = String(ev.sponsors || '').toLowerCase().split(/\s*[,&]\s*|\s+and\s+/).map(function (s) { return s.replace(/[^a-z0-9]/g, ''); }).filter(function (s) { return s.length >= 3; });
      var named = hits.filter(function (x) { var n = String(x.name).toLowerCase().replace(/[^a-z0-9]/g, ''); return sp.some(function (s) { return n.indexOf(s) !== -1 || n.indexOf(s.substring(0, 5)) !== -1; }); });
      if (named.length === 1) hits = named;
    }
    if (hits.length === 1) found = hits[0].gid;
  } catch (e) {}
  try { cache.put(key, found, 21600); } catch (e2) {}
  return found;
}

/**
 * Make a task for Stan. Returns { success, url } or { success:false, error, skipped }.
 * t = { name, notes, ev }
 */
function createFollowUpTask_(t) {
  if (isTestMode_()) return { success: false, skipped: true, error: 'Test copy: not sent to Asana.' };
  if (!asanaToken_()) return { success: false, skipped: true, error: 'Asana isn\'t connected yet (ASANA_ACCESS_TOKEN).' };
  var props = PropertiesService.getScriptProperties();
  var project = props.getProperty('ASANA_PROJECT') || ASANA_DEFAULTS_.project;
  var section = props.getProperty('ASANA_SECTION') || (project === ASANA_DEFAULTS_.project ? ASANA_DEFAULTS_.section : '');
  var data = {
    workspace: ASANA_DEFAULTS_.workspace,
    name: String(t.name || 'Event follow-up').substring(0, 250),
    notes: String(t.notes || '').substring(0, 20000),
    assignee: props.getProperty('ASANA_ASSIGNEE') || ASANA_DEFAULTS_.assignee,
    due_on: asanaDueOn_(),
    memberships: [section ? { project: project, section: section } : { project: project }]
  };
  var evProject = '';
  try { evProject = asanaEventProject_(t.ev); } catch (e) {}
  if (evProject && evProject !== project) data.memberships.push({ project: evProject });
  if (project === ASANA_DEFAULTS_.project) {
    data.custom_fields = {}; data.custom_fields[ASANA_DEFAULTS_.categoryField] = ASANA_DEFAULTS_.categoryFollowUp;
  }
  var r = asanaFetch_('post', '/tasks', data);
  if (!r.ok && data.custom_fields) { delete data.custom_fields; r = asanaFetch_('post', '/tasks', data); }   // field not on that project
  if (!r.ok && data.memberships.length > 1) { data.memberships = data.memberships.slice(0, 1); r = asanaFetch_('post', '/tasks', data); }
  if (!r.ok) {
    Logger.log('Asana task failed ' + r.code + ': ' + JSON.stringify(r.errors));
    return { success: false, error: 'Asana said no (' + r.code + ').' };
  }
  return { success: true, gid: r.data.gid, url: r.data.permalink_url || ('https://app.asana.com/0/0/' + r.data.gid) };
}

function recapUrlFor_(ev) {
  try { return getInternalBaseUrl() + '?view=recap&event=' + checkinSlug_(ev.eventName); } catch (e) { return ''; }
}

function eventLabelFor_(ev) {
  var d = ev && ev.eventDate ? String(ev.eventDate).substring(5, 10).replace('-', '/').replace(/^0/, '').replace('/0', '/') : '';
  return (d ? d + ' ' : '') + (ev.externalEventName || ev.eventName);
}

// ───────────── 1. partner "need help" (called from PartnerRecap.gs) ─────────────

function followUpTaskForPartnerHelp_(ev, partner, person, quality, notes) {
  return createFollowUpTask_({
    ev: ev,
    name: 'Event follow-up: help ' + partner + ' follow up with ' + person.name + (person.company ? ' (' + person.company + ')' : ''),
    notes: partner + ' asked for help following up with ' + person.name +
      (person.title || person.company ? ', ' + [person.title, person.company].filter(Boolean).join(' at ') : '') +
      ', from ' + eventLabelFor_(ev) + '.\n\n' +
      (quality ? 'Conversation quality: ' + quality + '\n' : '') + (notes ? 'Partner notes: ' + notes + '\n' : '') +
      '\nAll partner answers: ' + recapUrlFor_(ev) + '\n\nMade by the Event Dash from the partner follow-up link.'
  });
}

// ───────────── 2. post-event survey sweep ─────────────

/** Trigger target: hourly. Events in the last 21 days with a survey response sheet. */
function sweepEventFollowUps() {
  // 11/7: intro opt-ins also go to the Event Intro Queue for Spot (EventIntros.gs). Runs even without Asana.
  var queued = 0;
  try { if (!isTestMode_()) queued = queueRecentEventIntros_(); } catch (qe) { Logger.log('Intro queue: ' + qe.message); }
  try { if (!isTestMode_()) autoLinkedInDrafts_(); } catch (le) { Logger.log('LinkedIn drafts: ' + le.message); }
  try { if (!isTestMode_() && typeof checkWebsiteVersion_ === 'function') checkWebsiteVersion_(); } catch (we) { Logger.log('Website version: ' + we.message); }  // 11/7 (WebsitePublish.gs)
  try { if (!isTestMode_() && typeof flushStaleSlackDigest_ === 'function') flushStaleSlackDigest_(); } catch (de) { Logger.log('Slack digest: ' + de.message); }
  if (isTestMode_() || !asanaToken_()) return 'Skipped Asana: ' + (isTestMode_() ? 'test copy' : 'no ASANA_ACCESS_TOKEN') + '. ' + queued + ' intro(s) queued for Spot.';
  var tz = Session.getScriptTimeZone();
  var from = Utilities.formatDate(new Date(Date.now() - 21 * 86400000), tz, 'yyyy-MM-dd');
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var made = 0;
  try { if (typeof syncRecentEventsAsana_ === 'function') syncRecentEventsAsana_(); } catch (ae) { Logger.log('Asana project sync: ' + ae.message); }  // 11/7 (AsanaSync.gs)
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < from || d > today) return;
    try { made += sweepSurveyFollowUps_(ev).made; } catch (e) { Logger.log('Follow-up sweep ' + ev.eventName + ': ' + e.message); }
  });
  return made + ' follow-up task(s) made.';
}

function surveySheetFor_(ev) {
  var content = getEventContent_(ev.eventName) || {};
  var id = content._postSurveyResponseSheetId;
  if (!id && ev.driveFolderId) {
    var files = DriveApp.getFolderById(ev.driveFolderId).getFilesByName(ev.eventName + ' Post-Event Survey (Responses)');
    if (files.hasNext()) id = files.next().getId();
  }
  return id ? SpreadsheetApp.openById(id).getSheets()[0] : null;
}

/** Survey answers that ask for something: intro "Yes" and a named referral. */
function surveyFollowUpRequests_(headers, row) {
  var h = headers.map(function (x) { return String(x || '').trim(); });
  var out = [];
  h.forEach(function (label, i) {
    var v = String(row[i] == null ? '' : row[i]).trim();
    if (!v) return;
    if (/open to an introduction|introduction to/i.test(label) && /^yes/i.test(v)) out.push({ kind: 'intro', question: label, answer: v });
    if (/refer to the storm king|industry friends/i.test(label) && !/^(no|n\/a|na|none|not at this time|-|nope)\.?$/i.test(v) && v.length > 3) {
      out.push({ kind: 'referral', question: label, answer: v });
    }
  });
  return out;
}

/** One event's survey. Returns { made, waiting: [{name, kind, answer}] }. */
function sweepSurveyFollowUps_(ev, dryRun) {
  var sheet = surveySheetFor_(ev);
  var out = { made: 0, waiting: [], done: [], responses: 0 };
  if (!sheet || sheet.getLastRow() < 2) return out;
  var data = sheet.getDataRange().getValues();
  out.responses = data.length - 1;
  var headers = data[0];
  var nameIdx = headers.map(function (x) { return String(x || '').trim().toLowerCase(); }).indexOf('name');
  var taskIdx = headers.map(function (x) { return String(x || '').trim(); }).indexOf(FOLLOWUP_TASK_COL);
  var col = null;
  for (var i = 1; i < data.length; i++) {
    var asks = surveyFollowUpRequests_(headers.filter(function (x, j) { return j !== taskIdx; }), data[i].filter(function (x, j) { return j !== taskIdx; }));
    if (typeof spotIntrosOn_ === 'function' && spotIntrosOn_()) asks = asks.filter(function (a) { return a.kind !== 'intro'; });  // 11/7: Spot sends and logs these (EventIntros.gs)
    if (!asks.length) continue;
    var who = nameIdx >= 0 ? String(data[i][nameIdx] || '').trim() : '';
    if (taskIdx >= 0 && String(data[i][taskIdx] || '').trim()) {
      asks.forEach(function (a) { out.done.push({ name: who, kind: a.kind, answer: a.answer, task: String(data[i][taskIdx]) }); });
      continue;
    }
    if (dryRun) { asks.forEach(function (a) { out.waiting.push({ name: who, kind: a.kind, answer: a.answer }); }); continue; }
    var lines = asks.map(function (a) { return (a.kind === 'intro' ? 'Wants an introduction. ' : 'Referred someone. ') + a.question + '\n→ ' + a.answer; });
    var kinds = asks.map(function (a) { return a.kind; });
    var res = createFollowUpTask_({
      ev: ev,
      name: 'Event follow-up: ' + (who || 'a guest') + ' · ' + (kinds.indexOf('intro') !== -1 ? 'wants an intro' : 'referred someone') + ' (' + eventLabelFor_(ev) + ')',
      notes: (who || 'A guest') + ' answered the post-event survey for ' + eventLabelFor_(ev) + ':\n\n' + lines.join('\n\n') +
        '\n\nRecap: ' + recapUrlFor_(ev) + '\n\nMade by the Event Dash from the survey.'
    });
    if (!res.success) { asks.forEach(function (a) { out.waiting.push({ name: who, kind: a.kind, answer: a.answer, error: res.error }); }); if (res.skipped) break; continue; }
    if (!col) col = findOrCreateResponseCol_(sheet, FOLLOWUP_TASK_COL);
    sheet.getRange(i + 1, col).setValue(res.url);
    out.made++;
    asks.forEach(function (a) { out.done.push({ name: who, kind: a.kind, answer: a.answer, task: res.url }); });
  }
  return out;
}

/** Recap page: survey follow-up requests and whether each is in Asana. Staff only. */
function getSurveyFollowUps(eventId) {
  requireStaff_();
  return surveyFollowUpsData_(eventId);
}

/** CV78: also sent with the recap itself (one call instead of two). */
function surveyFollowUpsData_(eventId) {
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var r = { made: 0, waiting: [], done: [] }, noSurvey = false;
  try { r = sweepSurveyFollowUps_(ev, true); } catch (e) { noSurvey = true; }
  var intros = [];
  try { intros = listIntroRequests_(eventId); } catch (e2) {}
  var spotIntros = [];
  try { spotIntros = eventIntroQueueFor_(eventId); } catch (e3) {}
  return { success: true, connected: !!asanaToken_() && !isTestMode_(), noSurvey: noSurvey, responses: r.responses || 0, waiting: r.waiting, done: r.done, intros: intros,
    spotIntros: spotIntros, spotOn: (function () { try { return spotIntrosOn_(); } catch (e4) { return false; } })() };
}

/** Staff: run the survey check for this event now. */
function sendSurveyFollowUpsNow(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  if (!asanaToken_() || isTestMode_()) return { success: false, error: isTestMode_() ? 'Test copy: not sent to Asana.' : 'Asana isn\'t connected yet. Add ASANA_ACCESS_TOKEN in Script Properties.' };
  var r = sweepSurveyFollowUps_(ev);
  return { success: true, made: r.made, waiting: r.waiting, done: r.done };
}

// ───────────── 3. "Send to Asana" on a recap note ─────────────

function sendEventNoteToAsana(eventId, noteId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var note = listEventNotes_(eventId).filter(function (n) { return n.id === String(noteId); })[0];
  if (!note) return { success: false, error: 'Note not found.' };
  if (note.asanaUrl) return { success: true, url: note.asanaUrl, already: true };
  var res = createFollowUpTask_({
    ev: ev,
    name: (note.type === 'Intro request' ? 'Intro request' : 'Event follow-up') + ': ' + (note.guest ? note.guest + (note.company ? ' (' + note.company + ')' : '') + ' · ' : '') +
      note.text.replace(/\s+/g, ' ').substring(0, 90) + (note.text.length > 90 ? '…' : ''),
    notes: note.type + ' from ' + eventLabelFor_(ev) + (note.guest ? ', about ' + note.guest + (note.company ? ' (' + note.company + ')' : '') : '') + ':\n\n' +
      note.text + '\n\nNoted by ' + note.author + ', ' + note.created + '.\nRecap: ' + recapUrlFor_(ev)
  });
  if (!res.success) return res;
  setEventNoteAsanaUrl_(eventId, noteId, res.url);
  return { success: true, url: res.url, notes: listEventNotes_(eventId) };
}

/** Run once from the editor. Hourly survey check; replaces any earlier copy. */
function installFollowUpSweep() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sweepEventFollowUps') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sweepEventFollowUps').timeBased().everyHours(1).create();
  return 'Hourly survey follow-up check installed.' + (asanaToken_() ? '' : ' Add ASANA_ACCESS_TOKEN in Script Properties so it can make tasks.');
}

/** Run once from the editor after saving the token: makes no task, just checks access. */
function checkAsanaConnection() {
  if (!asanaToken_()) return 'No ASANA_ACCESS_TOKEN in Script Properties yet.';
  var r = asanaFetch_('get', '/users/me');
  return r.ok ? 'Connected to Asana as ' + r.data.name + ' (' + r.data.email + ').' : 'Asana refused the token (' + r.code + ').';
}
