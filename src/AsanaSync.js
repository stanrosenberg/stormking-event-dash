/**
 * AsanaSync.gs · CODE_VERSION 78 · The Dash and the event's Asana project keep
 * each other up to date (Stan, 11/7: stop doing the same step twice).
 *
 * Each event has its own Asana project made from the dinner template
 * ("11/5 NYC Vidovo Pebble Dinner"). The hourly follow-up sweep finds it (the
 * one project whose name starts with the event's date, or the one set on the
 * recap) and:
 *
 *   - completes template tasks the Dash can see are done, with a comment
 *     saying why: Create Event LP + RSVP Survey, Create calendar invite,
 *     the 50% / 80% / 100% / 120% full targets, the day-before reminder (only
 *     when it was sent automatically), Post Event Survey;
 *   - keeps four recap checklist items and their Asana tasks in step, both
 *     ways: emails sent (Thanks for coming / Missed You Sequence), intros made
 *     to the sponsor, success review scheduled, final invoice sent. Tick it in
 *     either place and the other follows.
 *
 * It only ever completes tasks; it never reopens, renames or deletes one.
 * Needs ASANA_ACCESS_TOKEN.
 */

var ASANA_SYNC_RULES_ = [
  { re: /create event lp|rsvp survey/i, fact: 'lp', why: 'the landing page and RSVP form are live' },
  { re: /create calendar invite/i, fact: 'calendar', why: 'the calendar invite exists' },
  { re: /at least 50% full/i, fact: 'fill50', why: 'approved guests reached 50% of the target' },
  { re: /at least 80% full/i, fact: 'fill80', why: 'approved guests reached 80% of the target' },
  { re: /at least 100% full/i, fact: 'fill100', why: 'approved guests reached the target' },
  { re: /120% full/i, fact: 'fill120', why: 'approved guests reached 120% of the target' },
  { re: /day before (dinner )?reminder|final email confirmation|^send reminder email/i, fact: 'dayBeforeSent', why: 'the day-before reminder was sent automatically' },
  { re: /friday before reminder|email #2 to members/i, fact: 'weekNoteSent', why: 'the week-out reminder was sent automatically' },
  { re: /^create guest list/i, fact: 'guestList', why: 'guests are being approved in the Dash queue' },
  { re: /create linkedin post/i, tick: 'linkedin', why: '"LinkedIn post published" is ticked on the recap' },
  { re: /add no shows to .missed you/i, tick: 'sent', why: '"emails sent" is ticked on the recap' },
  { re: /^post event survey/i, fact: 'survey', why: 'the post-event survey exists and is open to guests' },
  { re: /thanks? (you )?for coming|recap\/\s*"?thank you"? email/i, tick: 'sent', why: '"emails sent" is ticked on the recap' },
  { re: /missed you sequence/i, tick: 'sent', why: '"emails sent" is ticked on the recap' },
  { re: /intro relevant members to sponsor/i, tick: 'intros', why: '"intros made" is ticked on the recap' },
  { re: /review success/i, tick: 'review', why: '"success review scheduled" is ticked on the recap' },
  { re: /remaining .*invoice|final invoice|invoice for doordash/i, tick: 'invoice', why: '"final invoice sent" is ticked on the recap' }
];

/** The event's Asana project: the one set on the recap, else the date match. */
function asanaProjectFor_(ev) {
  var slug = checkinSlug_(ev.eventName);
  var set = PropertiesService.getScriptProperties().getProperty('ASANA_EVENT_PROJECTS');
  var map = {}; try { map = JSON.parse(set || '{}') || {}; } catch (e) {}
  if (map[slug]) return map[slug] === 'none' ? '' : map[slug];
  try { return asanaEventProject_(ev) || ''; } catch (e2) { return ''; }
}

/** Staff (recap): set the event's Asana project from a link or id ("none" turns the sync off for it). */
function setEventAsanaProject(eventId, linkOrId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var v = String(linkOrId || '').trim();
  var gid = v.toLowerCase() === 'none' ? 'none' : ((v.match(/\d{10,}/) || [])[0] || '');
  if (!gid) return { success: false, error: 'Paste the Asana project link.' };
  var props = PropertiesService.getScriptProperties();
  var map = {}; try { map = JSON.parse(props.getProperty('ASANA_EVENT_PROJECTS') || '{}') || {}; } catch (e) {}
  map[checkinSlug_(ev.eventName)] = gid;
  props.setProperty('ASANA_EVENT_PROJECTS', JSON.stringify(map));
  return getEventAsanaSync(eventId);
}

/** What the Dash knows is done for this event. */
function asanaSyncFacts_(ev) {
  var slug = checkinSlug_(ev.eventName);
  var R = null; try { R = buildRecap_(slug); } catch (e) {}
  var c = (R && R.counts) || {}, target = Number(ev.targetAttendees) || 0, pct = target ? (c.approved || 0) / target : 0;
  var auto = {}; try { auto = autoSettingsFor_(slug) || {}; } catch (e2) {}
  var survey = null; try { survey = surveySheetFor_(ev); } catch (e3) {}
  return {
    lp: !!ev.responseSheetUrl, calendar: !!ev.calendarEventId,
    fill50: pct >= 0.5, fill80: pct >= 0.8, fill100: pct >= 1, fill120: pct >= 1.2,
    dayBeforeSent: /sent/.test(String(auto.dayBeforeDone || '')),
    weekNoteSent: /sent/.test(String(auto.weekNoteDone || '')),
    guestList: (c.approved || 0) > 0,
    survey: !!survey
  };
}

/** Sync one event. Returns { project, completed: [names], ticked: [keys], error }. */
function syncEventAsana_(ev) {
  if (!asanaToken_() || isTestMode_()) return { error: 'Asana not connected' };
  var project = asanaProjectFor_(ev);
  if (!project) return { error: 'No Asana project found for this event' };
  var r = asanaFetch_('get', '/projects/' + project + '/tasks?opt_fields=name,completed,permalink_url&limit=100');
  if (!r.ok) return { project: project, error: 'Asana said no (' + r.code + ')' };
  var slug = checkinSlug_(ev.eventName);
  var ticks = checklistTicks_(slug), facts = null, completed = [], ticked = [], changedTicks = false;
  (r.data || []).forEach(function (t) {
    var name = String(t.name || '');
    if (/^event follow-up:/i.test(name)) return;  // the Dash's own tasks
    var bare = name.replace(/^\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?\s*/, '').trim();  // "11/5 Thanks for coming email" → "Thanks for coming email"
    var rule = ASANA_SYNC_RULES_.filter(function (x) { return x.re.test(bare); })[0];
    if (!rule) return;
    if (rule.tick && t.completed && !ticks[rule.tick]) { ticks[rule.tick] = new Date().toISOString(); changedTicks = true; ticked.push(rule.tick); return; }
    if (t.completed) return;
    var done = rule.tick ? !!ticks[rule.tick] : !!(facts || (facts = asanaSyncFacts_(ev)))[rule.fact];
    if (!done) return;
    var u = asanaFetch_('put', '/tasks/' + t.gid, { completed: true });
    if (u.ok) {
      completed.push(name.trim());
      try { asanaFetch_('post', '/tasks/' + t.gid + '/stories', { text: 'Completed by the Event Dash: ' + rule.why + '.' }); } catch (se) {}
    }
  });
  if (changedTicks) PropertiesService.getScriptProperties().setProperty('CHECKLIST_' + slug, JSON.stringify(ticks));
  return { project: project, completed: completed, ticked: ticked };
}

/** Hourly (from sweepEventFollowUps): events from 45 days before to 30 days after. */
function syncRecentEventsAsana_() {
  if (!asanaToken_() || isTestMode_()) return 0;
  var tz = Session.getScriptTimeZone();
  var from = Utilities.formatDate(new Date(Date.now() - 30 * 86400000), tz, 'yyyy-MM-dd');
  var to = Utilities.formatDate(new Date(Date.now() + 45 * 86400000), tz, 'yyyy-MM-dd');
  var n = 0;
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < from || d > to) return;
    try { var s = syncEventAsana_(ev); n += (s.completed || []).length + (s.ticked || []).length; } catch (e) { Logger.log('Asana sync ' + ev.eventName + ': ' + e.message); }
  });
  return n;
}

/** Staff (recap): which Asana project, and sync now. */
function getEventAsanaSync(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  if (!asanaToken_()) return { success: true, connected: false };
  var s = syncEventAsana_(ev);
  var name = '';
  if (s.project) { var p = asanaFetch_('get', '/projects/' + s.project + '?opt_fields=name,permalink_url'); if (p.ok && p.data) name = p.data.name; }
  return { success: true, connected: true, project: s.project || '', projectName: name, projectUrl: s.project ? 'https://app.asana.com/0/' + s.project : '',
           completed: s.completed || [], ticked: s.ticked || [], error: s.error || '' };
}
